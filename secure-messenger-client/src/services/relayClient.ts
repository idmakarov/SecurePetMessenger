import * as signalR from '@microsoft/signalr';

import {
  deriveSharedSecret,
  deriveUserId,
  encryptMessage,
  exportPublicKey,
  generateIdentityKeyPair,
  generateSigningKeyPair,
  importPublicKey,
  signChallenge,
} from './crypto';

const API_URL = 'http://localhost:5127'; // Замените порт на ваш из вывода dotnet run

export interface EncryptedMessagePacket {
  messageId: string;
  senderId: string;
  recipientId: string;
  iv: string;
  ciphertext: string;
  timestampUnixMs: number;
}

export interface UserIdentityDto {
  userId: string;
  encryptionPubKey: string;
  signingPubKey: string;
}

export class RelayClient {
  private connection: signalR.HubConnection | null = null;
  private token: string | null = null;
  private encKeys!: CryptoKeyPair;
  private signKeys!: CryptoKeyPair;
  public userId: string = '';

  // Кэш общих AES-ключей с собеседниками: Map[recipientId -> CryptoKey]
  private sharedSecrets = new Map<string, CryptoKey>();

  /**
   * 1. Генерирует ключи, проходит Challenge-Response и подключается к SignalR
   */
  async connect(onMessageReceived: (senderId: string, text: string) => void): Promise<string> {
    this.encKeys = await generateIdentityKeyPair();
    this.signKeys = await generateSigningKeyPair();

    const encPubBase64 = await exportPublicKey(this.encKeys.publicKey);
    const signPubBase64 = await exportPublicKey(this.signKeys.publicKey);
    this.userId = await deriveUserId(this.signKeys.publicKey);

    // Шаг 1: Запрос Challenge
    const challengeRes = await fetch(`${API_URL}/api/auth/challenge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: this.userId,
        encryptionPubKey: encPubBase64,
        signingPubKey: signPubBase64,
      }),
    });

    if (!challengeRes.ok) {
      throw new Error('Ошибка запроса challenge');
    }
    const { nonce } = await challengeRes.json();

    // Шаг 2: Подпись nonce и получение JWT
    const signature = await signChallenge(nonce, this.signKeys.privateKey);
    const verifyRes = await fetch(`${API_URL}/api/auth/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: this.userId,
        signature,
      }),
    });

    if (!verifyRes.ok) {
      throw new Error('Ошибка проверки подписи на сервере');
    }
    const { token } = await verifyRes.json();
    this.token = token;

    // Шаг 3: Подключение к SignalR с передачей JWT
    this.connection = new signalR.HubConnectionBuilder()
      .withUrl(`${API_URL}/hubs/chat`, {
        accessTokenFactory: () => this.token!,
      })
      .withAutomaticReconnect()
      .build();

    // Подписка на входящие зашифрованные пакеты
    this.connection.on('ReceiveMessage', async (packet: EncryptedMessagePacket) => {
      try {
        const sharedKey = await this.getOrDeriveSharedSecret(packet.senderId);
        const { decryptMessage } = await import('./crypto');
        const plainText = await decryptMessage({ iv: packet.iv, ciphertext: packet.ciphertext }, sharedKey);
        onMessageReceived(packet.senderId, plainText);
      } catch (err) {
        console.error('Не удалось расшифровать входящее сообщение:', err);
      }
    });

    await this.connection.start();
    return this.userId;
  }

  /**
   * Получает публичный ключ собеседника с сервера и вычисляет общий AES-секрет
   */
  private async getOrDeriveSharedSecret(peerUserId: string): Promise<CryptoKey> {
    const cached = this.sharedSecrets.get(peerUserId);
    if (cached) return cached;

    const res = await fetch(`${API_URL}/api/users/${peerUserId}`, {
      headers: { Authorization: `Bearer ${this.token}` },
    });

    if (!res.ok) {
      throw new Error(`Пользователь ${peerUserId} не найден на сервере`);
    }

    const peer: UserIdentityDto = await res.json();
    const peerPubKey = await importPublicKey(peer.encryptionPubKey);
    const secret = await deriveSharedSecret(this.encKeys.privateKey, peerPubKey);

    this.sharedSecrets.set(peerUserId, secret);
    return secret;
  }

  /**
   * Шифрует текст и отправляет через SignalR
   */
  async sendTextMessage(recipientId: string, text: string): Promise<string> {
    if (!this.connection) {
      throw new Error('Сначала выполните вход (connect)');
    }

    // Если соединение отвалилось (например, после HMR или сна вкладки), переподключаем
    if (this.connection.state === signalR.HubConnectionState.Disconnected) {
      await this.connection.start();
    }

    if (this.connection.state !== signalR.HubConnectionState.Connected) {
      throw new Error(`Соединение еще не готово (текущий статус: ${this.connection.state})`);
    }

    const sharedKey = await this.getOrDeriveSharedSecret(recipientId);
    const encrypted = await encryptMessage(text, sharedKey);

    const packet: EncryptedMessagePacket = {
      messageId: crypto.randomUUID(),
      senderId: this.userId,
      recipientId,
      iv: encrypted.iv,
      ciphertext: encrypted.ciphertext,
      timestampUnixMs: Date.now(),
    };

    const ack = await this.connection.invoke<{ messageId: string; status: string }>('SendMessage', packet);
    return ack.status;
  }
}
