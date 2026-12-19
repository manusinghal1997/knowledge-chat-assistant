import { useState } from 'react';
import Documents from './Documents';

export default function App() {
  const [message, setMessage] = useState('');
  const [reply, setReply] = useState('');
  const [sources, setSources] = useState([]);
  const [sending, setSending] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault(); // Keep the browser from reloading the page.
    const text = message.trim();
    if (!text || sending) return;
    
    setSending(true);
    setReply('');
    setSources([]);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: text, mode: 'traditional' }),
      });

      const data = await response.json();
      if (!response.ok) {
        setReply(data.error?.message || 'Could not generate an answer.');
        return;
      }
      setReply(data.answer);
      setSources(data.sources);
    } catch {
      setReply('Could not read a reply. Check that both servers are running.');
    } finally {
      setSending(false);
    }
  }

  return (
    <main>
      <header>
        <span className="book" aria-hidden="true" />
        <h1>Knowledge <em>Assistant</em></h1>
      </header>
      <Documents />
      <form onSubmit={handleSubmit}>
        <label htmlFor="message">Your question</label>
        <input
          id="message"
          placeholder="What would you like to know?"
          value={message}
          onChange={(event) => setMessage(event.target.value)}
        />
        <button type="submit" disabled={sending || !message.trim()}>
          {sending ? 'Thinking…' : 'Ask assistant'} <span aria-hidden="true">↗</span>
        </button>
      </form>
      <section aria-live="polite">
        {reply && <><h2>Answer</h2><p>{reply}</p></>}
        {sources.map(source => (
          <details key={source.chunkId}>
            <summary>[{source.label}] {source.fileName} · page {source.pageNumber}</summary>
            <p>{source.excerpt}</p>
          </details>
        ))}
      </section>
    </main>
  );
}
