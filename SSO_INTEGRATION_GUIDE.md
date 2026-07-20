# Panduan Integrasi SSO (Single Sign-On) OIDC via API Gateway
## Backendify Identity Provider (IdP)

Dokumen ini menjelaskan cara mengintegrasikan aplikasi client (seperti Customer Portal, WhatsApp Dashboard, atau aplikasi eksternal) dengan Backendify Identity Provider melalui **API Gateway** menggunakan standar **OpenID Connect (OIDC)**.

---

## 1. Konfigurasi Endpoint OIDC (via API Gateway)

Semua komunikasi OIDC dari client harus diarahkan melalui **API Gateway** (Port `8601`) dengan prefix `/api/auth` agar melewati lapisan keamanan, rate limiting bypass untuk otentikasi, dan CORS gateway:

| Nama Endpoint | URL (melalui API Gateway) | Deskripsi |
|---|---|---|
| **OIDC Discovery** | `http://localhost:8601/api/auth/.well-known/openid-configuration` | Mengembalikan konfigurasi OIDC dalam format JSON. |
| **Authorization Endpoint** | `http://localhost:8601/api/auth/oauth/authorize` | Tempat redirect user untuk login dan persetujuan (consent). |
| **Token Endpoint** | `http://localhost:8601/api/auth/oauth/token` | Menukar authorization code dengan Access / ID Token. |
| **Userinfo Endpoint** | `http://localhost:8601/api/auth/api/userinfo` | Mengambil data profil detail pengguna terautentikasi. |
| **Public Client Info** | `http://localhost:8601/api/auth/oauth/client-info` | Mengambil detail publik client (seperti nama aplikasi) berdasarkan `client_id`. |

*Catatan: Port `8601` adalah port default API Gateway. Gateway akan meneruskan request ke port internal Identity Provider (`8600`) secara otomatis.*

---

## 2. Pilihan Alur Autentikasi Standar Industri

Backendify IdP mendukung dua varian utama alur autentikasi OIDC berdasarkan jenis aplikasi client:

### A. Authorization Code Flow dengan PKCE (Sangat Direkomendasikan untuk SPA & Mobile App)
Digunakan untuk **Public Clients** (seperti aplikasi Single Page App berbasis React/Next.js client-side, Vue, mobile app) di mana **Client Secret tidak dapat disimpan secara aman** karena kode berjalan di peramban pengguna. Sebagai gantinya, PKCE (*Proof Key for Code Exchange*) digunakan untuk mencegah intersepsi kode otorisasi.

### B. Standard Authorization Code Flow (Untuk Web App Server-Side)
Digunakan untuk **Confidential Clients** (seperti aplikasi Express.js Backend, Go backend, Laravel) yang memiliki server backend aman untuk menyimpan dan memproses **Client Secret** tanpa terekspos ke browser.

---

## 3. Alur Detil Autentikasi

### Alur 1: OIDC PKCE Flow (Untuk Public Client / SPA)

```mermaid
sequenceDiagram
    autonumber
    actor User as Pengguna
    participant SPA as Web App Browser (Client)
    participant Gateway as API Gateway (Port 8601)
    participant IdP as Identity Provider (Port 8600)

    User->>SPA: Klik "Login SSO"
    Note over SPA: Generasi lokal:<br/>1. code_verifier (random acak)<br/>2. code_challenge (SHA-256 hash + Base64Url)
    SPA->>SPA: Simpan code_verifier di sessionStorage
    SPA->>User: Redirect ke Gateway (/api/auth/oauth/authorize)
    Note over SPA,User: URL Params: client_id, response_type=code, redirect_uri, scope, code_challenge, code_challenge_method=S256
    User->>Gateway: Kirim request otorisasi
    Gateway->>IdP: Teruskan ke (/oauth/authorize)
    Note over IdP: IdP cek cookie "jwt".<br/>Jika ada sesi aktif, otomatis login (Auto-SSO).<br/>Jika tidak ada, tampilkan Form Login & Halaman Consent.
    User->>IdP: Autentikasi / Setujui Akses (Consent)
    IdP->>User: Redirect kembali ke Client Callback URL
    Note over IdP,User: Redirect ke: redirect_uri?code=AUTH_CODE
    User->>SPA: Muat halaman Callback dengan AUTH_CODE
    SPA->>SPA: Ambil code_verifier dari sessionStorage
    SPA->>Gateway: POST /api/auth/oauth/token (Exchange Code)
    Note over SPA,Gateway: Kirim JSON/Form: grant_type, client_id, code, redirect_uri, code_verifier
    Gateway->>IdP: Teruskan ke (/oauth/token)
    Note over IdP: IdP menghitung SHA-256 verifier<br/>dan mencocokkan dengan challenge awal
    IdP->>SPA: Kirim Access Token, Refresh Token & ID Token (JWT)
    SPA->>User: Login Sukses (Simpan token di localStorage)
```

---

### Alur 2: Standard Flow (Untuk Confidential Client / Server-Side)

```mermaid
sequenceDiagram
    autonumber
    actor User as Pengguna
    participant Browser as Browser Pengguna
    participant Server as Client Server (Backend)
    participant Gateway as API Gateway (Port 8601)
    participant IdP as Identity Provider (Port 8600)

    User->>Browser: Akses Web App
    Browser->>Server: Request Login
    Server->>Browser: Redirect ke Gateway (/api/auth/oauth/authorize)
    Note over Server,Browser: URL Params: client_id, response_type=code, redirect_uri, scope, state
    Browser->>Gateway: Kirim request otorisasi
    Gateway->>IdP: Teruskan ke (/oauth/authorize)
    User->>IdP: Masukkan kredensial & setujui akses
    IdP->>Browser: Redirect kembali ke Client Server Callback URL
    Note over IdP,Browser: Redirect ke: redirect_uri?code=AUTH_CODE&state=STATE
    Browser->>Server: Kirim AUTH_CODE ke Server Backend
    Server->>Gateway: POST /api/auth/oauth/token (Exchange Code via Backend)
    Note over Server,Gateway: Kirim: grant_type, client_id, client_secret, code, redirect_uri
    Gateway->>IdP: Teruskan ke (/oauth/token)
    IdP->>Server: Return Access Token & ID Token (JWT) via Gateway
    Server->>Browser: Kirim Sesi Aplikasi Baru (Cookie / Sesi Lokal)
```

---

## 4. Contoh Kode Implementasi PKCE (Client-Side)

Berikut adalah contoh implementasi modul PKCE murni di frontend (Javascript/Typescript) tanpa menggunakan pustaka eksternal:

### A. Generator PKCE (`pkce.ts`)
Tulis helper ini di aplikasi client Anda untuk memproses kriptografi random verifier dan SHA-256 challenge:

```typescript
// Menghasilkan string acak kriptografis untuk code_verifier
export function generateRandomString(length: number): string {
  const possible = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
  let text = '';
  for (let i = 0; i < length; i++) {
    text += possible.charAt(Math.floor(Math.random() * possible.length));
  }
  return text;
}

// Menghasilkan code_challenge dari code_verifier dengan SHA-256 dan Base64URL encoding
export async function generateCodeChallenge(codeVerifier: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(codeVerifier);
  const digest = await window.crypto.subtle.digest('SHA-256', data);
  
  const bytes = new Uint8Array(digest);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const base64 = window.btoa(binary);
  return base64
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}
```

### B. Memulai Login SSO (Pengalihan Ke IdP)
```typescript
import { generateRandomString, generateCodeChallenge } from './pkce';

async function startLoginFlow() {
  const verifier = generateRandomString(64);
  // Simpan secara lokal untuk diverifikasi saat kembali di callback
  sessionStorage.setItem('code_verifier', verifier);

  const challenge = await generateCodeChallenge(verifier);
  const clientId = 'cli_your_client_id_here';
  const redirectUri = encodeURIComponent('http://localhost:7502/callback');

  const authorizeUrl = `http://localhost:8601/api/auth/oauth/authorize?` + 
    `client_id=${clientId}` +
    `&redirect_uri=${redirectUri}` +
    `&response_type=code` +
    `&scope=openid%20profile%20email%20roles` +
    `&code_challenge=${challenge}` +
    `&code_challenge_method=S256`;

  window.location.href = authorizeUrl;
}
```

### C. Menukarkan Code Dengan Token (Pada Halaman `/callback`)
```typescript
async function handleCallbackAndExchangeToken(code: string) {
  const verifier = sessionStorage.getItem('code_verifier') || '';
  const clientId = 'cli_your_client_id_here';
  const redirectUri = 'http://localhost:7502/callback';

  const response = await fetch('http://localhost:8601/api/auth/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      grant_type: 'authorization_code',
      client_id: clientId,
      code: code,
      redirect_uri: redirectUri,
      code_verifier: verifier // Sertakan verifier acak awal
    })
  });

  const result = await response.json();
  if (response.ok) {
    // Simpan token untuk sesi aplikasi client
    localStorage.setItem('token', result.access_token);
    localStorage.setItem('refresh_token', result.refresh_token);
    window.location.href = '/dashboard';
  } else {
    console.error('Token exchange failed:', result.message);
  }
}
```

---

## 5. Scope Akses yang Didukung

Aplikasi client dapat meminta akses informasi pengguna tertentu dengan menyertakan scope berikut pada parameter URL otorisasi:

*   `openid` (Wajib): Menandakan alur autentikasi OIDC dan meminta ID Token.
*   `profile`: Memberikan akses ke nama lengkap, bio, avatar, dan detail profil publik pengguna.
*   `email`: Memberikan akses ke alamat email pengguna.
*   `roles`: Memberikan akses ke daftar peran (role) pengguna di sistem Backendify (misal: `admin`, `developer`, `user`).
