import {
  decryptMessage,
  deriveSharedSecret,
  encryptMessage,
  exportPublicKey,
  generateIdentityKeyPair,
  importPublicKey,
} from './services/crypto';

export async function runCryptoDemo() {
  console.log('--- 1. Генерация ключей ---');
  const aliceKeys = await generateIdentityKeyPair();
  const bobKeys = await generateIdentityKeyPair();

  // Симулируем отправку публичных ключей на сервер в виде строк Base64
  const alicePubStr = await exportPublicKey(aliceKeys.publicKey);
  const bobPubStr = await exportPublicKey(bobKeys.publicKey);
  console.log('Публичный ключ Алисы (для сервера):', alicePubStr);

  console.log('--- 2. Вычисление общего секрета ---');
  // Алиса получает строку Боба с сервера и импортирует ее
  const bobPubImportedByAlice = await importPublicKey(bobPubStr);
  const aliceSharedSecret = await deriveSharedSecret(aliceKeys.privateKey, bobPubImportedByAlice);

  // Боб получает строку Алисы с сервера и импортирует ее
  const alicePubImportedByBob = await importPublicKey(alicePubStr);
  const bobSharedSecret = await deriveSharedSecret(bobKeys.privateKey, alicePubImportedByBob);

  console.log('--- 3. Переписка ---');
  const originalText = 'Привет, Боб! Сервер никогда не прочитает это сообщение 🔒';

  // Алиса шифрует
  const packetForServer = await encryptMessage(originalText, aliceSharedSecret);
  console.log('Пакет, который видит .NET-сервер:', packetForServer);

  // Боб расшифровывает
  const decryptedText = await decryptMessage(packetForServer, bobSharedSecret);
  console.log('Боб расшифровал:', decryptedText);
}
