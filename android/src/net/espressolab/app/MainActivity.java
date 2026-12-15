package net.espressolab.app;

import android.app.Activity;
import android.content.Intent;
import android.content.res.Configuration;
import android.os.Build;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.Executors;
import org.json.JSONObject;

public class MainActivity extends Activity {
  private WebView web;
  private ValueCallback<Uri[]> chooser;
  private String exportText;
  private static final java.util.concurrent.ExecutorService worker =
      Executors.newCachedThreadPool();
  private static PlanAuth auth;
  private static PlanApi api;
  private volatile boolean destroyed;

  @Override
  public void onCreate(Bundle state) {
    super.onCreate(state);
    web = new WebView(this);
    android.widget.FrameLayout container = new android.widget.FrameLayout(this);
    if (Build.VERSION.SDK_INT >= 30) {
      getWindow().setDecorFitsSystemWindows(false);
      getWindow().setNavigationBarContrastEnforced(false);
      // The WebView is already inside the safe area. Do not apply it again in CSS.
      container.setOnApplyWindowInsetsListener((view, insets) -> {
        android.graphics.Insets edges = insets.getInsets(WindowInsets.Type.systemBars()
            | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
        view.setPadding(edges.left, edges.top, edges.right, edges.bottom);
        return WindowInsets.CONSUMED;
      });
    }
    class ThemeBridge {
      @JavascriptInterface public boolean isDark() {
        return (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK)
            == Configuration.UI_MODE_NIGHT_YES;
      }

      @JavascriptInterface public void apply(boolean dark) {
        runOnUiThread(() -> {
          if (destroyed) return;
          int color = dark ? 0xff1e1916 : 0xfff7f4ee;
          container.setBackgroundColor(color);
          web.setBackgroundColor(color);
          getWindow().setStatusBarColor(color);
          getWindow().setNavigationBarColor(color);
          if (Build.VERSION.SDK_INT >= 30) {
            int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            getWindow().getInsetsController().setSystemBarsAppearance(dark ? 0 : mask, mask);
          } else {
            int flags = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            getWindow().getDecorView().setSystemUiVisibility(dark ? 0 : flags);
          }
        });
      }
    }
    ThemeBridge theme = new ThemeBridge();
    web.addJavascriptInterface(theme, "AndroidTheme");
    container.addView(web);
    setContentView(container);
    container.post(() -> theme.apply(theme.isDark()));
    WebSettings settings = web.getSettings();
    settings.setJavaScriptEnabled(true);
    settings.setDomStorageEnabled(true);
    settings.setAllowFileAccess(false);
    settings.setAllowContentAccess(true);
    web.addJavascriptInterface(new ExportBridge(), "AndroidExport");
    web.addJavascriptInterface(new AiBridge(), "AndroidAI");
    web.setWebViewClient(
        new WebViewClient() {
          @Override
          public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
            return !isLocal(request.getUrl());
          }

          @Override
          public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest request) {
            Uri u = request.getUrl();
            if (!isLocal(u))
              return new WebResourceResponse(
                  "text/plain",
                  "UTF-8",
                  403,
                  "Forbidden",
                  java.util.Collections.emptyMap(),
                  new ByteArrayInputStream(new byte[0]));
            String path = u.getPath();
            if (path == null || path.equals("/")) path = "/index.html";
            if (path.contains("..") || path.substring(1).contains("/"))
              return new WebResourceResponse(
                  "text/plain",
                  "UTF-8",
                  403,
                  "Forbidden",
                  java.util.Collections.emptyMap(),
                  new ByteArrayInputStream(new byte[0]));
            String mime =
                path.endsWith(".js")
                    ? "text/javascript"
                    : path.endsWith(".css")
                        ? "text/css"
                        : path.endsWith(".html")
                            ? "text/html"
                            : path.endsWith(".svg")
                                ? "image/svg+xml"
                                : path.endsWith(".webmanifest")
                                    ? "application/manifest+json"
                                    : path.endsWith(".png")
                                        ? "image/png"
                                        : "application/octet-stream";
            try {
              boolean font = path.endsWith(".woff2");
              return new WebResourceResponse(
                  font ? "font/woff2" : mime, font ? null : "UTF-8", getAssets().open("public" + path));
            } catch (IOException e) {
              return new WebResourceResponse(
                  "text/plain",
                  "UTF-8",
                  404,
                  "Not Found",
                  java.util.Collections.emptyMap(),
                  new ByteArrayInputStream(new byte[0]));
            }
          }
        });
    web.setWebChromeClient(
        new WebChromeClient() {
          @Override
          public boolean onShowFileChooser(
              WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (chooser != null) chooser.onReceiveValue(null);
            chooser = callback;
            try {
              startActivityForResult(params.createIntent(), 1);
            } catch (Exception e) {
              chooser = null;
              callback.onReceiveValue(null);
              return false;
            }
            return true;
          }
        });
    web.loadUrl("https://appassets.androidplatform.net/index.html");
  }

  private boolean isLocal(Uri u) {
    return "https".equals(u.getScheme())
        && "appassets.androidplatform.net".equals(u.getHost())
        && (u.getPort() == -1 || u.getPort() == 443);
  }

  @Override
  protected void onActivityResult(int request, int result, Intent data) {
    super.onActivityResult(request, result, data);
    if (request == 1 && chooser != null) {
      chooser.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
      chooser = null;
    }
    if (request == 2 && result == RESULT_OK && data != null && exportText != null) {
      try (OutputStream out = getContentResolver().openOutputStream(data.getData())) {
        if (out != null) out.write(exportText.getBytes(StandardCharsets.UTF_8));
      } catch (IOException e) {
        android.widget.Toast.makeText(
                this, "Esportazione non riuscita", android.widget.Toast.LENGTH_LONG)
            .show();
      }
    }
    if (request == 2) exportText = null;
  }

  @Override
  public void onBackPressed() {
    if (web.canGoBack()) web.goBack();
    else super.onBackPressed();
  }

  @Override
  protected void onDestroy() {
    destroyed = true;
    web.destroy();
    super.onDestroy();
  }

  private class ExportBridge {
    @JavascriptInterface
    public void save(String name, String text) {
      runOnUiThread(
          () -> {
            exportText = text;
            Intent intent =
                new Intent(Intent.ACTION_CREATE_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE)
                    .setType(name.endsWith(".csv") ? "text/csv" : "application/json")
                    .putExtra(Intent.EXTRA_TITLE, name);
            try {
              startActivityForResult(intent, 2);
            } catch (Exception e) {
              exportText = null;
              android.widget.Toast.makeText(
                      MainActivity.this,
                      "Esportazione non disponibile",
                      android.widget.Toast.LENGTH_LONG)
                  .show();
            }
          });
    }
  }

  private void initAI() throws Exception {
    synchronized (MainActivity.class) {
      if (auth == null) {
        PlanAuth next = new PlanAuth(getApplicationContext());
        api = new PlanApi(next);
        auth = next;
      }
    }
  }

  private class AiBridge {
    @JavascriptInterface
    public void ask(String id, String payload) {
      if (id == null || id.length() > 80 || payload == null || payload.length() > 4200000) return;
      worker.execute(
          () -> {
            JSONObject answer;
            try {
              initAI();
              JSONObject data = new JSONObject(payload);
              String type = data.optString("type");
              switch (type) {
                case "status":
                  answer = auth.status();
                  break;
                case "connect":
                  answer = auth.connect(data.optBoolean("newAccount", false));
                  break;
                case "cancel":
                  auth.cancel();
                  answer = auth.status();
                  break;
                case "disconnect":
                  answer = auth.disconnect();
                  break;
                case "select":
                  answer = auth.select(data.getString("accountId"));
                  break;
                case "models":
                  answer = api.models();
                  break;
                case "coach":
                case "recognition":
                  answer = new JSONObject().put("text", api.ask(data));
                  break;
                default:
                  throw new PlanApi.SafeError("Richiesta non valida.");
              }
            } catch (Exception e) {
              String message =
                  (e instanceof PlanApi.SafeError || e instanceof PlanAuth.SafeError)
                      ? e.getMessage()
                      : "Operazione ChatGPT non riuscita. Riprova.";
              try {
                answer = new JSONObject().put("error", message);
              } catch (Exception ignored) {
                return;
              }
            }
            String script =
                "window.androidAIResult("
                    + JSONObject.quote(id)
                    + ","
                    + JSONObject.quote(answer.toString())
                    + ")";
            runOnUiThread(
                () -> {
                  if (!destroyed) web.evaluateJavascript(script, null);
                });
          });
    }
  }
}
