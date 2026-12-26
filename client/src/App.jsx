import { useState } from 'react';
import Documents from './Documents';

export default function App() {
  const [message, setMessage] = useState('');
  const [reply, setReply] = useState('');
  const [sources, setSources] = useState([]);
  const [sending, setSending] = useState(false);
  const [mode, setMode] = useState('traditional');
  const [trace, setTrace] = useState(null);

  async function handleSubmit(event) {
    event.preventDefault(); // Keep the browser from reloading the page.
    const text = message.trim();
    if (!text || sending) return;
    
    setSending(true);
    setReply('');
    setSources([]);
    setTrace(null);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: text, mode }),
      });

      const data = await response.json();
      if (!response.ok) {
        setReply(data.error?.message || 'Could not generate an answer.');
        return;
      }
      setReply(data.answer);
      setSources(data.sources);
      if (data.metrics) setTrace({ activity: data.activity, metrics: data.metrics });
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
        <label htmlFor="mode">Retrieval mode</label>
        <select id="mode" value={mode} disabled={sending} onChange={event => setMode(event.target.value)}>
          <option value="traditional">Traditional</option>
          <option value="agentic">Agentic</option>
        </select>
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
        {trace && <details>
          <summary>Retrieval activity · {trace.metrics.toolCalls} tool calls · {trace.metrics.modelCalls} model calls · {trace.metrics.elapsedMs} ms</summary>
          <ol>{trace.activity.map((step, i) => <li key={i}>
            {step.name}{step.query && ': ' + step.query}
            {step.fileName && ' · ' + step.fileName}
            {step.hitCount != null && ' · ' + step.hitCount + ' hits'}
            {step.error && ' · ' + step.error} · {step.latencyMs} ms
          </li>)}</ol>
        </details>}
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
