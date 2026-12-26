const test = require("node:test");
const assert = require("node:assert/strict");
const { retrieve } = require("./agentService");

const documents = new Map(["Cedar", "Maple"].map(id => [id, { metadata: { id, fileName: id + ".pdf", pageCount: 1 } }]));
function call(id, name, args) {
  return { id, type: "function", function: { name, arguments: JSON.stringify(args) } };
}
const searches = [...documents.keys()].map(id => call(id, "searchKnowledgeBase", { query: id + " timeout", documentId: id }));
function hit(id) {
  return { id, fileName: id + ".pdf", pageNumber: 1, text: id === "Cedar" ? "30 seconds" : "10 seconds" };
}
const synthesis = { content: JSON.stringify({ claims: [{ text: "Cedar waits longer.", labels: [1, 2] }] }) };

test("two scoped searches follow the initial search; fourth request cannot run", async () => {
  const executed = [];
  const result = await retrieve("Compare timeouts", documents, async options => {
    if (!options.tools) return synthesis;
    assert.equal(JSON.parse(options.messages.at(-1).content).catalog.length, 2);
    return { tool_calls: [...searches, call("extra", "searchKnowledgeBase", { query: "extra" })] };
  }, async (_, query, id) => { executed.push(query); return [hit(id || "Cedar")]; });
  assert.deepEqual(executed, ["Compare timeouts", "Cedar timeout", "Maple timeout"]);
  assert.deepEqual(result.sources.map(s => s.chunkId), ["Cedar", "Maple"]);
  assert.match(result.activity[3].error, /budget/);
  assert.equal(result.metrics.modelCalls, 2);
});

test("four calls in one round count invalid attempts and deduplicate evidence", async () => {
  let executions = 0;
  const result = await retrieve("Compare", documents, async options => {
    if (options.tools) return { tool_calls: [call("bad", "unknown", {}), ...searches, call("extra", "listDocuments", {})] };
    return { content: JSON.stringify({ claims: [{ text: "30 seconds", labels: [1] }] }) };
  }, async () => { executions++; return [hit("Cedar")]; });
  assert.equal(executions, 2);
  assert.equal(result.metrics.toolCalls, 3);
  assert.equal(result.sources.length, 1);
  assert.match(result.activity[1].error, /invalid/);
  assert.match(result.activity[3].error, /budget/);
});

test("a planner that stops immediately cannot skip the original question search", async () => {
  const result = await retrieve("Nested Loops in python", documents, async options => {
    if (options.tools) return { content: "Done" };
    return { content: JSON.stringify({ claims: [{ text: "A loop inside another loop.", labels: [1] }] }) };
  }, async (_, query) => {
    assert.equal(query, "Nested Loops in python");
    return [{ id: "python:27", fileName: "python notes.pdf", pageNumber: 28, text: "A loop inside another loop." }];
  });
  assert.equal(result.sources[0].pageNumber, 28);
  assert.equal(result.metrics.toolCalls, 1);
});

test("empty index never calls the model", async () => {
  const result = await retrieve("Compare", new Map(), () => assert.fail("Unexpected model call"));
  assert.deepEqual(result.sources, []);
  assert.equal(result.metrics.modelCalls, 0);
});
