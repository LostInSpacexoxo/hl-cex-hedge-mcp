import assert from "node:assert/strict";
import { test } from "node:test";
import { Ledger } from "../dist/ledger.js";
const plan = {
  grossUsd: "100",
  baseSize: "0.3",
  legs: [
    { side: "sell", unitBase: "1", quantity: "0.3" },
    { side: "buy", unitBase: "0.1", quantity: "3" },
  ],
};
test("reserve before submission, reconcile partials and cancel acknowledged IDs only", async () => {
  const actions = [];
  const ledger = new Ledger((l) => ({
    async submit() {
      actions.push(l.side);
      return { id: l.side };
    },
    async status(id) {
      return {
        state: actions.includes("cancel") || id === "buy" ? "closed" : "open",
        filled: id === "buy" ? 3 : ".1",
      };
    },
    async cancel(id) {
      actions.push("cancel", id);
    },
  }));
  await assert.rejects(
    ledger.execute({ ...plan, grossUsd: "100.00000000001" }),
  );
  await assert.rejects(
    ledger.execute({ ...plan, legs: [...plan.legs, ...plan.legs] }),
  );
  const [a, b] = await Promise.allSettled([
    ledger.execute(plan),
    ledger.execute(plan),
  ]);
  assert.equal(b.status, "rejected");
  assert.equal(a.value.residualBase, "0.2");
  assert.deepEqual(actions, ["sell", "buy", "cancel", "sell"]);
  await ledger.lookup(a.value.hedgeId, "cancel");
  await assert.rejects(ledger.lookup("foreign", "cancel"));
  assert.equal(actions.length, 4);
});
test("ambiguous submissions are neither retried nor treated as zero fills", async () => {
  let submits = 0,
    cancels = 0;
  const ledger = new Ledger((l) => ({
    async submit() {
      submits++;
      if (l.side === "buy") throw Error();
      return { id: 123 };
    },
    async status() {
      return { state: "closed", filled: ".2" };
    },
    async cancel() {
      cancels++;
    },
  }));
  const h = await ledger.execute(plan);
  assert.equal(h.residualBase, null);
  assert.equal(h.confirmedNetBase, "-0.2");
  await ledger.lookup(h.hedgeId, "cancel");
  await assert.rejects(ledger.execute(plan));
  assert.equal(submits, 2);
  assert.equal(cancels, 0);
});
