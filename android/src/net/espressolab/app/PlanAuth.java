package net.espressolab.app;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.AtomicFile;
import java.io.*;
import java.math.BigInteger;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.security.spec.*;
import java.util.*;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONArray;
import org.json.JSONObject;

/** Native OAuth session. Credentials never cross the WebView bridge. */
public final class PlanAuth {
  public static final class SafeError extends Exception {
    public SafeError(String message) {
      super(message);
    }
  }

  private static final String ISSUER = "https://auth.openai.com";
  private static final String RESOURCE = "https://api.openai.com/v1";
  private static final String PLAN = "chatgpt.tokens.use.direct";
  private static final String SCOPES =
      "openid profile email offline_access resource.invoke " + PLAN;
  private static final String ALIAS = "espresso-plan-auth-v1";
  private final Context context;
  private final AtomicFile file;
  private final SecureRandom random = new SecureRandom();
  private JSONObject data;
  private volatile ServerSocket listener;
  private volatile long generation;
  private volatile boolean pending;

  public PlanAuth(Context context) throws Exception {
    this.context = context.getApplicationContext();
    file = new AtomicFile(new File(this.context.getFilesDir(), "plan-auth.dat"));
    data = read();
    if (!data.has("host")) {
      data.put("host", "urn:uuid:" + UUID.randomUUID());
      save();
    }
  }

  private SecretKey key() throws Exception {
    KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
    ks.load(null);
    if (!ks.containsAlias(ALIAS)) {
      KeyGenerator gen =
          KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
      gen.init(
          new KeyGenParameterSpec.Builder(
                  ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
              .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
              .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
              .build());
      gen.generateKey();
    }
    return (SecretKey) ks.getKey(ALIAS, null);
  }

  private JSONObject read() throws Exception {
    byte[] all;
    try (FileInputStream in = file.openRead()) {
      all = readBytes(in, 1024 * 1024);
    } catch (FileNotFoundException e) {
      return new JSONObject().put("profiles", new JSONArray());
    }
    if (all.length < 29 || all[0] != 1) throw new SafeError("Archivio ChatGPT non leggibile.");
    Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
    cipher.init(
        Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, Arrays.copyOfRange(all, 1, 13)));
    return new JSONObject(
        new String(
            cipher.doFinal(Arrays.copyOfRange(all, 13, all.length)), StandardCharsets.UTF_8));
  }

  private void save() throws Exception {
    Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
    cipher.init(Cipher.ENCRYPT_MODE, key());
    byte[] iv = cipher.getIV(),
        encrypted = cipher.doFinal(data.toString().getBytes(StandardCharsets.UTF_8));
    FileOutputStream out = null;
    try {
      out = file.startWrite();
      out.write(1);
      out.write(iv);
      out.write(encrypted);
      file.finishWrite(out);
    } catch (Exception e) {
      if (out != null) file.failWrite(out);
      throw new SafeError("Impossibile salvare la sessione ChatGPT.");
    }
  }

  private JSONObject active() {
    JSONArray profiles = data.optJSONArray("profiles");
    String id = data.optString("active", "");
    if (profiles != null)
      for (int i = 0; i < profiles.length(); i++) {
        JSONObject p = profiles.optJSONObject(i);
        if (p != null && id.equals(p.optString("clientId"))) return p;
      }
    return null;
  }

  private static boolean hasScope(JSONObject p) {
    if (p == null) return false;
    for (String s : p.optString("scope", "").split("\\s+")) if (PLAN.equals(s)) return true;
    return false;
  }

  public synchronized JSONObject status() throws Exception {
    JSONObject p = active();
    boolean connected = p != null && !p.optString("accessToken", "").isEmpty();
    JSONObject result =
        new JSONObject()
            .put("connected", connected)
            .put("authorized", connected && hasScope(p))
            .put("pending", pending);
    JSONArray accounts = new JSONArray(), profiles = data.getJSONArray("profiles");
    for (int i = 0; i < profiles.length(); i++) {
      JSONObject row = profiles.getJSONObject(i);
      String id = row.optString("localId", "");
      if (!id.isEmpty()) {
        String email = row.optString("email", "");
        accounts.put(
            new JSONObject()
                .put("id", id)
                .put("label", (email.isEmpty() ? "Account ChatGPT" : email) + " · " + (i + 1)));
      }
    }
    result.put("accounts", accounts);
    if (p != null && !p.optString("localId", "").isEmpty())
      result.put("activeId", p.getString("localId"));
    if (p != null && !p.optString("email", "").isEmpty()) result.put("email", p.optString("email"));
    return result;
  }

  private String randomString(int n) {
    byte[] b = new byte[n];
    random.nextBytes(b);
    return b64(b);
  }

  private static String b64(byte[] b) {
    return Base64.getUrlEncoder().withoutPadding().encodeToString(b);
  }

  private static byte[] unb64(String s) {
    return Base64.getUrlDecoder().decode(s);
  }

  private static boolean same(String a, String b) {
    return a != null
        && b != null
        && MessageDigest.isEqual(
            a.getBytes(StandardCharsets.UTF_8), b.getBytes(StandardCharsets.UTF_8));
  }

  private static String enc(String s) throws Exception {
    return URLEncoder.encode(s, "UTF-8");
  }

  private static String form(Map<String, String> p) throws Exception {
    StringBuilder b = new StringBuilder();
    for (Map.Entry<String, String> e : p.entrySet()) {
      if (b.length() > 0) b.append('&');
      b.append(enc(e.getKey())).append('=').append(enc(e.getValue()));
    }
    return b.toString();
  }

  private static Map<String, String> params(String... v) {
    Map<String, String> m = new LinkedHashMap<>();
    for (int i = 0; i < v.length; i += 2) m.put(v[i], v[i + 1]);
    return m;
  }

  private static byte[] readBytes(InputStream in, int limit) throws Exception {
    ByteArrayOutputStream out = new ByteArrayOutputStream();
    byte[] b = new byte[4096];
    int n;
    while ((n = in.read(b)) != -1) {
      if (out.size() + n > limit) throw new IOException();
      out.write(b, 0, n);
    }
    return out.toByteArray();
  }

  private static JSONObject request(String url, Map<String, String> body) throws Exception {
    URL u = new URL(url);
    if (!"https".equals(u.getProtocol())
        || !"auth.openai.com".equals(u.getHost())
        || (u.getPort() != -1 && u.getPort() != 443)
        || u.getUserInfo() != null) throw new SafeError("Endpoint ChatGPT non valido.");
    HttpsURLConnection c = (HttpsURLConnection) u.openConnection();
    c.setConnectTimeout(15000);
    c.setReadTimeout(30000);
    c.setInstanceFollowRedirects(false);
    try {
      if (body != null) {
        c.setRequestMethod("POST");
        c.setDoOutput(true);
        c.setRequestProperty("Content-Type", "application/x-www-form-urlencoded");
        byte[] bytes = form(body).getBytes(StandardCharsets.UTF_8);
        try (OutputStream out = c.getOutputStream()) {
          out.write(bytes);
        }
      }
      int code = c.getResponseCode();
      if (code < 200 || code >= 300)
        throw new SafeError("ChatGPT non riesce a completare la richiesta.");
      try (InputStream in = c.getInputStream()) {
        byte[] bytes = readBytes(in, 1024 * 1024);
        return bytes.length == 0
            ? new JSONObject()
            : new JSONObject(new String(bytes, StandardCharsets.UTF_8));
      }
    } finally {
      c.disconnect();
    }
  }

  private static JSONObject metadata() throws Exception {
    JSONObject m = request(ISSUER + "/.well-known/openid-configuration", null);
    if (!ISSUER.equals(m.optString("issuer")))
      throw new SafeError("Configurazione ChatGPT non valida.");
    return m;
  }

  private static JSONObject token(Map<String, String> p) throws Exception {
    JSONObject t = request(ISSUER + "/api/accounts/oauth/token", p);
    if (t.optString("access_token").isEmpty()
        || !"bearer".equalsIgnoreCase(t.optString("token_type"))
        || t.optLong("expires_in", 0) <= 0
        || t.optLong("expires_in", 0) > 315360000L)
      throw new SafeError("Credenziali ChatGPT incomplete.");
    return t;
  }

  private synchronized void ensureAttempt(long g) throws Exception {
    if (!pending || generation != g) throw new SafeError("Collegamento annullato.");
  }

  public JSONObject connect(boolean newAccount) throws Exception {
    final long g;
    final JSONObject previous;
    final ServerSocket server;
    synchronized (this) {
      if (pending) throw new SafeError("Un collegamento ChatGPT è già in corso.");
      server = new ServerSocket();
      server.bind(new InetSocketAddress(InetAddress.getByName("127.0.0.1"), 0));
      server.setSoTimeout(1000);
      listener = server;
      pending = true;
      g = ++generation;
      previous = newAccount ? null : active();
    }
    Intent service = new Intent(context, LoginService.class);
    try {
      synchronized (this) {
        ensureAttempt(g);
        context.startService(service);
      }
      String state = randomString(32), nonce = randomString(32), verifier = randomString(48);
      String redirect = "http://127.0.0.1:" + server.getLocalPort() + "/auth/callback";
      String client = previous == null ? "" : previous.optString("clientId", "");
      Map<String, String> p =
          params(
              "client_id",
              client.isEmpty() ? "dynamic_agent_client" : client,
              "ext_agent_host_id",
              data.getString("host"),
              "response_type",
              "code",
              "redirect_uri",
              redirect,
              "scope",
              SCOPES,
              "resource",
              RESOURCE,
              "state",
              state,
              "nonce",
              nonce,
              "code_challenge_method",
              "S256",
              "code_challenge",
              b64(
                  MessageDigest.getInstance("SHA-256")
                      .digest(verifier.getBytes(StandardCharsets.US_ASCII))));
      if (client.isEmpty()) p.put("agent_name_hint", "Espresso Lab");
      else {
        if (!previous.optString("idToken", "").isEmpty())
          p.put("id_token_hint", previous.getString("idToken"));
        if (!previous.optString("email", "").isEmpty())
          p.put("login_hint", previous.getString("email"));
      }
      ensureAttempt(g);
      Intent intent =
          new Intent(Intent.ACTION_VIEW, Uri.parse(ISSUER + "/api/accounts/authorize?" + form(p)));
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
      context.startActivity(intent);
      long deadline = System.currentTimeMillis() + 140000;
      while (System.currentTimeMillis() < deadline) {
        ensureAttempt(g);
        Socket socket;
        try {
          socket = server.accept();
        } catch (SocketTimeoutException e) {
          continue;
        }
        boolean matched = false;
        try (Socket s = socket) {
          try {
            s.setSoTimeout(3000);
            String line = readRequestLine(s.getInputStream());
            if (line == null) {
              respond(s, false);
              continue;
            }
            String[] req = line.split(" ");
            if (req.length != 3 || !"GET".equals(req[0])) {
              respond(s, false);
              continue;
            }
            URI uri = new URI(req[1]);
            if (uri.isAbsolute()
                || !"/auth/callback".equals(uri.getRawPath())
                || uri.getRawFragment() != null) {
              respond(s, false);
              continue;
            }
            Map<String, String> query = parseQuery(uri.getRawQuery());
            if (!same(state, query.get("state"))) {
              respond(s, false);
              continue;
            }
            matched = true;
            if (query.containsKey("error")) {
              throw new SafeError("Collegamento annullato o autorizzazione non concessa.");
            }
            String code = query.get("code"),
                issued = query.containsKey("client_id") ? query.get("client_id") : client;
            if (code == null
                || code.isEmpty()
                || issued == null
                || issued.isEmpty()
                || issued.length() > 500
                || "dynamic_agent_client".equals(issued)
                || (!client.isEmpty() && !client.equals(issued))) {
              throw new SafeError("Registrazione ChatGPT incompleta.");
            }
            // Preserve the registration if the one-time exchange fails.
            synchronized (this) {
              ensureAttempt(g);
              JSONArray a = data.getJSONArray("profiles");
              boolean found = false;
              for (int i = 0; i < a.length(); i++)
                if (issued.equals(a.getJSONObject(i).optString("clientId"))) found = true;
              if (!found) {
                a.put(
                    new JSONObject()
                        .put("clientId", issued)
                        .put("localId", UUID.randomUUID().toString()));
                if (active() == null) data.put("active", issued);
                save();
              }
            }
            JSONObject t =
                token(
                    params(
                        "grant_type",
                        "authorization_code",
                        "client_id",
                        issued,
                        "code",
                        code,
                        "code_verifier",
                        verifier,
                        "redirect_uri",
                        redirect,
                        "resource",
                        RESOURCE));
            JSONObject m = metadata();
            JSONObject keys = request(m.getString("jwks_uri"), null);
            JSONObject identity =
                verifyIdentity(
                    t.getString("id_token"),
                    issued,
                    nonce,
                    keys,
                    previous == null ? null : previous.optString("subject", null));
            synchronized (this) {
              ensureAttempt(g);
              JSONArray a = data.getJSONArray("profiles");
              JSONObject profile = null;
              for (int i = 0; i < a.length(); i++)
                if (issued.equals(a.getJSONObject(i).optString("clientId")))
                  profile = a.getJSONObject(i);
              if (profile == null) throw new SafeError("Registrazione ChatGPT non disponibile.");
              String oldSubject = profile.optString("subject", "");
              if (!oldSubject.isEmpty() && !oldSubject.equals(identity.getString("subject")))
                throw new SafeError("Account ChatGPT diverso da quello registrato.");
              profile
                  .put("subject", identity.getString("subject"))
                  .put("email", identity.optString("email", ""))
                  .put("idToken", t.getString("id_token"));
              applyTokens(profile, t, false);
              data.put("active", issued);
              save();
            }
            respond(s, true);
            synchronized (this) {
              if (generation == g) pending = false;
              return status();
            }
          } catch (Exception e) {
            respond(s, false);
            if (matched) throw e;
          }
        }
      }
      throw new SafeError("Tempo per il collegamento scaduto. Riprova.");
    } catch (Exception e) {
      if (e instanceof SafeError) throw e;
      throw new SafeError("Collegamento ChatGPT non riuscito. Riprova.");
    } finally {
      synchronized (this) {
        if (generation == g) {
          pending = false;
          listener = null;
          context.stopService(service);
        }
      }
      try {
        server.close();
      } catch (Exception ignored) {
      }
    }
  }

  private static String readRequestLine(InputStream in) throws IOException {
    ByteArrayOutputStream line = new ByteArrayOutputStream();
    for (int i = 0; i < 8192; i++) {
      int c = in.read();
      if (c < 0) return null;
      if (c == '\n') return new String(line.toByteArray(), StandardCharsets.US_ASCII).trim();
      line.write(c);
    }
    return null;
  }

  private static Map<String, String> parseQuery(String raw) throws Exception {
    Map<String, String> q = new HashMap<>();
    if (raw == null || raw.length() > 8192) return q;
    for (String part : raw.split("&")) {
      String[] pair = part.split("=", 2);
      String k = URLDecoder.decode(pair[0], "UTF-8"),
          v = URLDecoder.decode(pair.length == 2 ? pair[1] : "", "UTF-8");
      if (q.put(k, v) != null) throw new SafeError("Collegamento non valido.");
    }
    return q;
  }

  private static void respond(Socket s, boolean ok) {
    try {
      String back = "intent://login/done#Intent;scheme=espressolab;package=net.espressolab.app;end";
      byte[] b = ("<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width, initial-scale=1'>"
          + "<title>Espresso Lab</title>"
          + (ok ? "<meta http-equiv=refresh content=\"0;url=" + back + "\">" : "")
          + "<style>body{background:#1e1916;color:#f4e9dc;text-align:center;padding:16vh 1em;font:18px system-ui}"
          + "a{display:inline-block;background:#e5a487;color:#30231d;padding:15px 20px;border-radius:12px;text-decoration:none}</style>"
          + "<h2>Espresso Lab</h2><p>" + (ok ? "Account collegato." : "Collegamento non completato.")
          + "</p><a href='" + back + "'>Torna a Espresso Lab</a>").getBytes(StandardCharsets.UTF_8);
      OutputStream o = s.getOutputStream();
      o.write(
          ("HTTP/1.1 "
                  + (ok ? "200 OK" : "400 Bad Request")
                  + "\r\n"
                  + "Content-Type: text/html; charset=utf-8\r\n"
                  + "Cache-Control: no-store\r\n"
                  + "Referrer-Policy: no-referrer\r\n"
                  + "Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'\r\n"
                  + "X-Content-Type-Options: nosniff\r\n"
                  + "Connection: close\r\n"
                  + "Content-Length: "
                  + b.length
                  + "\r\n\r\n")
              .getBytes(StandardCharsets.US_ASCII));
      o.write(b);
      o.flush();
    } catch (Exception ignored) {
    }
  }

  public synchronized void cancel() {
    if (pending) context.stopService(new Intent(context, LoginService.class));
    generation++;
    pending = false;
    if (listener != null)
      try {
        listener.close();
      } catch (Exception ignored) {
      }
    listener = null;
  }

  public synchronized JSONObject select(String id) throws Exception {
    if (pending) throw new SafeError("Un collegamento ChatGPT è già in corso.");
    JSONArray profiles = data.getJSONArray("profiles");
    for (int i = 0; i < profiles.length(); i++) {
      JSONObject p = profiles.getJSONObject(i);
      if (id != null && id.equals(p.optString("localId"))) {
        data.put("active", p.getString("clientId"));
        save();
        return status();
      }
    }
    throw new SafeError("Account ChatGPT non trovato.");
  }

  public synchronized JSONObject disconnect() throws Exception {
    cancel();
    JSONObject p;
    synchronized (this) {
      p = active();
    }
    boolean revoked = p == null || p.optString("refreshToken", "").isEmpty();
    if (!revoked)
      try {
        JSONObject m = metadata();
        request(
            m.getString("revocation_endpoint"),
            params(
                "token",
                p.getString("refreshToken"),
                "token_type_hint",
                "refresh_token",
                "client_id",
                p.getString("clientId")));
        revoked = true;
      } catch (Exception ignored) {
      }
    synchronized (this) {
      if (p != null) {
        p.remove("accessToken");
        p.remove("refreshToken");
        p.remove("idToken");
        p.remove("expiresAt");
        p.remove("scope");
        save();
      }
    }
    return status()
        .put("ok", true)
        .put("revoked", revoked)
        .put(
            "message",
            revoked
                ? "ChatGPT scollegato."
                : "Credenziali locali rimosse. Revoca remota non confermata: scollega Espresso Lab"
                    + " anche nelle impostazioni ChatGPT.");
  }

  private static void applyTokens(JSONObject p, JSONObject t, boolean refresh) throws Exception {
    p.put("accessToken", t.getString("access_token"))
        .put("expiresAt", System.currentTimeMillis() + t.getLong("expires_in") * 1000L);
    if (t.has("refresh_token")) p.put("refreshToken", t.getString("refresh_token"));
    else if (!refresh) p.remove("refreshToken");
    if (t.has("scope")) p.put("scope", t.getString("scope"));
    else if (!refresh) p.put("scope", "");
  }

  public synchronized String accessToken() throws Exception {
    JSONObject p = active();
    if (p == null || p.optString("accessToken", "").isEmpty())
      throw new SafeError("Collega il tuo account ChatGPT.");
    if (!hasScope(p)) throw new SafeError("Uso del piano ChatGPT non autorizzato.");
    if (p.optLong("expiresAt", 0) <= System.currentTimeMillis() + 60000) {
      String refresh = p.optString("refreshToken", "");
      if (refresh.isEmpty())
        throw new SafeError("Accesso ChatGPT scaduto. Collega di nuovo il tuo account.");
      try {
        JSONObject t =
            token(
                params(
                    "grant_type",
                    "refresh_token",
                    "client_id",
                    p.getString("clientId"),
                    "refresh_token",
                    refresh,
                    "resource",
                    RESOURCE));
        applyTokens(p, t, true);
        save();
      } catch (Exception e) {
        throw new SafeError("Rinnovo ChatGPT non riuscito. Ricollega l'account.");
      }
      if (!hasScope(p)) throw new SafeError("Uso del piano ChatGPT non autorizzato.");
    }
    return p.getString("accessToken");
  }

  static JSONObject verifyIdentity(
      String jwt, String client, String nonce, JSONObject jwks, String expected) throws Exception {
    try {
      if (jwt.length() > 32000) throw new Exception();
      String[] parts = jwt.split("\\.", -1);
      if (parts.length != 3) throw new Exception();
      JSONObject h = new JSONObject(new String(unb64(parts[0]), StandardCharsets.UTF_8)),
          c = new JSONObject(new String(unb64(parts[1]), StandardCharsets.UTF_8));
      String alg = h.getString("alg"), kid = h.getString("kid");
      if (kid.isEmpty() || !(alg.equals("RS256") || alg.equals("ES256")) || h.has("crit"))
        throw new Exception();
      JSONArray keys = jwks.getJSONArray("keys");
      PublicKey pub = null;
      for (int i = 0; i < keys.length(); i++) {
        JSONObject k = keys.getJSONObject(i);
        if (!kid.equals(k.optString("kid"))
            || (k.has("use") && !"sig".equals(k.optString("use")))
            || (k.has("alg") && !alg.equals(k.optString("alg")))) continue;
        if (alg.equals("RS256") && "RSA".equals(k.optString("kty")))
          pub =
              KeyFactory.getInstance("RSA")
                  .generatePublic(
                      new RSAPublicKeySpec(
                          new BigInteger(1, unb64(k.getString("n"))),
                          new BigInteger(1, unb64(k.getString("e")))));
        if (alg.equals("ES256")
            && "EC".equals(k.optString("kty"))
            && "P-256".equals(k.optString("crv"))) {
          AlgorithmParameters ap = AlgorithmParameters.getInstance("EC");
          ap.init(new ECGenParameterSpec("secp256r1"));
          ECParameterSpec spec = ap.getParameterSpec(ECParameterSpec.class);
          pub =
              KeyFactory.getInstance("EC")
                  .generatePublic(
                      new ECPublicKeySpec(
                          new ECPoint(
                              new BigInteger(1, unb64(k.getString("x"))),
                              new BigInteger(1, unb64(k.getString("y")))),
                          spec));
        }
        if (pub != null) break;
      }
      if (pub == null) throw new Exception();
      Signature sig =
          Signature.getInstance(alg.equals("RS256") ? "SHA256withRSA" : "SHA256withECDSA");
      sig.initVerify(pub);
      sig.update((parts[0] + "." + parts[1]).getBytes(StandardCharsets.US_ASCII));
      byte[] signature = unb64(parts[2]);
      if (alg.equals("ES256")) signature = ecdsaDer(signature);
      if (!sig.verify(signature)) throw new Exception();
      long now = System.currentTimeMillis() / 1000;
      Object aud = c.get("aud");
      boolean audience = client.equals(aud);
      int count = 1;
      if (aud instanceof JSONArray) {
        JSONArray a = (JSONArray) aud;
        count = a.length();
        audience = false;
        for (int i = 0; i < a.length(); i++) if (client.equals(a.optString(i))) audience = true;
      }
      if (!(c.opt("iss") instanceof String)
          || !(c.opt("sub") instanceof String)
          || !(c.opt("nonce") instanceof String)
          || !(c.opt("exp") instanceof Number)
          || (c.has("nbf") && !(c.opt("nbf") instanceof Number))
          || (c.has("iat") && !(c.opt("iat") instanceof Number))) throw new Exception();
      if (!ISSUER.equals(c.getString("iss"))
          || !audience
          || c.getLong("exp") <= now
          || !same(nonce, c.optString("nonce", null))
          || c.optString("sub", "").isEmpty()
          || (expected != null && !expected.isEmpty() && !expected.equals(c.optString("sub")))
          || (c.has("azp") && !client.equals(c.optString("azp")))
          || (count > 1 && !client.equals(c.optString("azp")))
          || (c.has("nbf") && c.getLong("nbf") > now + 60)
          || (c.has("iat") && c.getLong("iat") > now + 60)) throw new Exception();
      return new JSONObject()
          .put("subject", c.getString("sub"))
          .put("email", c.optString("email", ""));
    } catch (Exception e) {
      throw new SafeError("Identità ChatGPT non verificabile.");
    }
  }

  private static byte[] ecdsaDer(byte[] raw) throws Exception {
    if (raw.length != 64) throw new Exception();
    byte[] r = new BigInteger(1, Arrays.copyOfRange(raw, 0, 32)).toByteArray(),
        s = new BigInteger(1, Arrays.copyOfRange(raw, 32, 64)).toByteArray();
    ByteArrayOutputStream out = new ByteArrayOutputStream();
    out.write(0x30);
    out.write(4 + r.length + s.length);
    out.write(2);
    out.write(r.length);
    out.write(r);
    out.write(2);
    out.write(s.length);
    out.write(s);
    return out.toByteArray();
  }
}
