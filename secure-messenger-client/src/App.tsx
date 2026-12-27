import { runCryptoDemo } from './runCryptoDemo';

function App() {
  return (
    <div style={{ padding: '2rem' }}>
      <button onClick={runCryptoDemo}>Запустить тест шифрования (F12)</button>
    </div>
  );
}

export default App;
