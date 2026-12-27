// Тип пакета, который полетит по сети через .NET SignalR
export interface EncryptedPayload {
  iv: string; // Base64 (12 байт случайного вектора)
  ciphertext: string; // Base64 (зашифрованное сообщение)
}

// ==========================================
// 1. Утилиты конвертации: ArrayBuffer <-> Base64
// ==========================================

function bufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const binary = Array.from(bytes, (byte) => String.fromCharCode(byte)).join('');
  return window.btoa(binary);
}

function base64ToBuffer(base64: string): ArrayBuffer {
  const binary = window.atob(base64);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return bytes.buffer;
}

// ==========================================
// 2. Генерация и обмен ключами (ECDH)
// ==========================================

export async function generateIdentityKeyPair(): Promise<CryptoKeyPair> {
  return await window.crypto.subtle.generateKey(
    {
      name: 'ECDH',
      namedCurve: 'P-256',
    },
    true,
    ['deriveKey'],
  );
}

/**
 * Превращает публичный CryptoKey в строку Base64 (формат SPKI) для отправки на .NET-сервер.
 */
export async function exportPublicKey(publicKey: CryptoKey): Promise<string> {
  const exported = await window.crypto.subtle.exportKey('spki', publicKey);
  return bufferToBase64(exported);
}

/**
 * Превращает строку Base64, полученную с сервера от собеседника, обратно в объект CryptoKey.
 */
export async function importPublicKey(base64Key: string): Promise<CryptoKey> {
  const buffer = base64ToBuffer(base64Key);
  return await window.crypto.subtle.importKey(
    'spki',
    buffer,
    {
      name: 'ECDH',
      namedCurve: 'P-256',
    },
    true,
    [], // У импортированного публичного ключа список разрешений всегда пустой
  );
}

// ==========================================
// 3. Вычисление общего секрета (Shared Secret)
// ==========================================

/**
 * Смешивает ВАШ приватный ключ и ЧУЖОЙ публичный ключ.
 * На выходе получается симметричный ключ AES-256-GCM.
 */
export async function deriveSharedSecret(myPrivateKey: CryptoKey, theirPublicKey: CryptoKey): Promise<CryptoKey> {
  return await window.crypto.subtle.deriveKey(
    {
      name: 'ECDH',
      public: theirPublicKey,
    },
    myPrivateKey,
    {
      name: 'AES-GCM',
      length: 256, // 256-битный ключ
    },
    false, // false = сам AES-ключ нельзя извлечь в сыром виде (защита от XSS)
    ['encrypt', 'decrypt'],
  );
}

// ==========================================
// 4. Шифрование и дешифровка сообщений
// ==========================================

export async function encryptMessage(plaintext: string, sharedAesKey: CryptoKey): Promise<EncryptedPayload> {
  const encoder = new TextEncoder();
  const data = encoder.encode(plaintext);

  // Генерируем уникальный случайный IV (12 байт — рекомендация стандарта для AES-GCM)
  const iv = window.crypto.getRandomValues(new Uint8Array(12));

  const encryptedBuffer = await window.crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv: iv,
    },
    sharedAesKey,
    data,
  );

  return {
    iv: bufferToBase64(iv.buffer),
    ciphertext: bufferToBase64(encryptedBuffer),
  };
}

export async function decryptMessage(payload: EncryptedPayload, sharedAesKey: CryptoKey): Promise<string> {
  const ivBuffer = base64ToBuffer(payload.iv);
  const ciphertextBuffer = base64ToBuffer(payload.ciphertext);

  const decryptedBuffer = await window.crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: new Uint8Array(ivBuffer),
    },
    sharedAesKey,
    ciphertextBuffer,
  );

  const decoder = new TextDecoder();
  return decoder.decode(decryptedBuffer);
}

// ==========================================
// 5. Сохранение аккаунта и генерация UserId
// ==========================================

/**
 * Экспортирует приватный ключ в формат JWK (обычный JSON-объект),
 * чтобы сохранить его в локальную БД (IndexedDB) или скачать как файл бэкапа.
 */
export async function exportPrivateKey(privateKey: CryptoKey): Promise<JsonWebKey> {
  return await window.crypto.subtle.exportKey('jwk', privateKey);
}

/**
 * Восстанавливает объект CryptoKey из сохраненного JSON-объекта (JWK).
 */
export async function importPrivateKey(jwk: JsonWebKey): Promise<CryptoKey> {
  return await window.crypto.subtle.importKey(
    'jwk',
    jwk,
    {
      name: 'ECDH',
      namedCurve: 'P-256',
    },
    true,
    ['deriveKey'],
  );
}

/**
 * Вычисляет короткий и уникальный UserId из публичного ключа с помощью SHA-256.
 * Пример результата: "a3f9c812e4b0..." (первые 16 символов hex-хэша).
 */
export async function deriveUserId(publicKey: CryptoKey): Promise<string> {
  const exported = await window.crypto.subtle.exportKey('spki', publicKey);
  const hashBuffer = await window.crypto.subtle.digest('SHA-256', exported);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const fullHex = hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  return fullHex.slice(0, 16);
}

// ==========================================
// 6. Цифровая подпись ECDSA (для аутентификации)
// ==========================================

/**
 * Генерирует пару ключей ECDSA P-256 для подписи вызовов (Challenge) при входе.
 */
export async function generateSigningKeyPair(): Promise<CryptoKeyPair> {
  return await window.crypto.subtle.generateKey(
    {
      name: 'ECDSA',
      namedCurve: 'P-256',
    },
    true,
    ['sign', 'verify'],
  );
}

/**
 * Подписывает строку Base64 (nonce от сервера) приватным ключом ECDSA.
 * Возвращает подпись в Base64 (формат IEEE P1363 — совместим с .NET).
 */
export async function signChallenge(nonceBase64: string, privateSigningKey: CryptoKey): Promise<string> {
  const dataBuffer = base64ToBuffer(nonceBase64);
  const signatureBuffer = await window.crypto.subtle.sign(
    {
      name: 'ECDSA',
      hash: { name: 'SHA-256' },
    },
    privateSigningKey,
    dataBuffer,
  );
  return bufferToBase64(signatureBuffer);
}
