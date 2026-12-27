import { useRef, useState } from 'react';

import { RelayClient } from './services/relayClient';

export function RunDuoClientsDemo() {
  const clientRef = useRef(new RelayClient());
  const [myId, setMyId] = useState<string>('');
  const [peerId, setPeerId] = useState<string>('');
  const [text, setText] = useState<string>('');
  const [messages, setMessages] = useState<string[]>([]);

  const handleConnect = async () => {
    const id = await clientRef.current.connect((senderId, plainText) => {
      setMessages((prev) => [...prev, `[От ${senderId}]: ${plainText}`]);
    });
    setMyId(id);
  };

  const handleSend = async () => {
    if (!peerId || !text) return;
    const status = await clientRef.current.sendTextMessage(peerId.trim(), text);
    setMessages((prev) => [...prev, `[Я -> ${peerId}] (${status}): ${text}`]);
    setText('');
  };

  return (
    <div style={{ padding: 24, fontFamily: 'sans-serif', maxWidth: 600 }}>
      <h2>E2EE SignalR Messenger (MVP Test)</h2>

      {!myId ? (
        <button onClick={handleConnect}>Войти (сгенерировать ключи и подключиться)</button>
      ) : (
        <div>
          <p>
            <strong>Мой UserId:</strong> <code>{myId}</code>
          </p>

          <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
            <input
              placeholder="UserId собеседника"
              value={peerId}
              onChange={(e) => setPeerId(e.target.value)}
              style={{ flex: 1, padding: 6 }}
            />
          </div>

          <div style={{ display: 'flex', gap: 8, marginBottom: 20 }}>
            <input
              placeholder="Сообщение..."
              value={text}
              onChange={(e) => setText(e.target.value)}
              style={{ flex: 1, padding: 6 }}
            />
            <button onClick={handleSend}>Отправить</button>
          </div>

          <div style={{ border: '1px solid #ccc', padding: 12, minHeight: 150 }}>
            {messages.map((m, i) => (
              <div
                key={i}
                style={{ marginBottom: 6 }}
              >
                {m}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
