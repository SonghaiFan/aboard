# Typed consumers and application commands

This stage hardens the reusable library boundary. The standalone task consumer
at `/#tasks` imports only `@franklin-board/react`; it contains no narrative data,
syuze adapters, storage integrations inside the library, or extra React roots.

## One registry, two layers

```tsx
const itemTypes = {
  task: defineItemType<TaskData>({ component: TaskCard, validateData: isTaskData }),
};
const store = createBoardStore(document, {
  itemTypes,
  unknownTypes: 'reject',
  historyLimit: 100,
});
// <Board store={store} itemTypes={itemTypes} />
```

`validateData(data)` is optional and synchronous. It returns true for acceptable
JSON, or false/throws for invalid data. Core captures validator functions at store
creation; later registry mutations do not change an existing store's schema.
The validator sees detached, deeply frozen data, so it cannot coerce or mutate it.
The host owns migration/coercion before loading. Do not use external state or side
effects inside a validator.

A Board-created store takes its schema from the initial `itemTypes`. When passing
your own store, configure that store explicitly with the same registry. Register
stable component identities and create a new store for a different schema; this
stage does not implement hot-swapping schema versions or plugins.

Validation applies to initialization, external load, insert/import, updateData,
all built-in document commands and application transactions. Invalid data produces
`BoardValidationError` with `itemId`, `itemType`, and `reason` (`invalid-data` or
`unknown-type`), without embedding user data or a validator's error payload.
Structural JSON/geometry/container failures still use the existing core errors.
A rejection emits no commit and preserves the document, history/redo and session
focus. Undo/redo traverse already validated immutable snapshots.

Unregistered types are preserved by default for forward compatibility. Set
`unknownTypes: 'reject'` for a closed registry. Default folder shells (`kind:
'folder'`) remain available without registering a component; when a folder type is
registered, its validator runs normally. A registered type without a validator
still receives the standard JSON, geometry and membership validation.

The existing numeric `createBoardStore(document, 50)` history-limit argument stays
compatible. Options are additive; existing custom item types keep working.

## Application-owned commands

```ts
function completeAndArrange(store: BoardStore) {
  store.transaction('Complete and arrange tasks', draft => {
    let index = 0;
    for (const item of draft.items) {
      if (item.type !== 'task' || !isTaskData(item.data)) continue;
      item.data.status = 'done';
      item.x = 48 + index++ * 260;
      item.y = 100;
    }
  });
}
```

The synchronous updater receives a detached mutable document draft. It can add,
remove or update JSON items while preserving the structural contract. Container
membership must remain valid; singleton stacks normalize as in built-in commands.
The entire result is validated before touching live state. Successful changes
emit one labeled local commit and create one undo step; no-ops emit nothing.
Escaped draft references cannot mutate the committed snapshot. A throw, invalid
result, Promise-returning updater or nested store mutation aborts the transaction.
Prepare asynchronous work first, then apply its result in a synchronous transaction.

Only mutate the draft inside the updater. Use normal store methods outside it.
Commands are ordinary application functions; no global command bus, runtime plugin
loader or business-specific commands are imposed by the library.

## Concrete task consumer

`apps/playground/TaskExample.tsx` registers task status/title validation, a local
scratch input, one-card status toggling, and a single complete-and-arrange batch
command. It demonstrates rejected imports in an inline error, undo/redo, host-owned
local persistence, and reuse of the existing Folder/Stack controls. The scratch
input stays in the same component across command changes, moves and history.
Real remount/reload resets scratch text, while document task data reloads normally.

Core tests cover all ingress failures, registry policy/stability and transaction
rollback/isolation. The single retained browser smoke covers invalid imports
without writes, one-step geometry/data undo, React state identity and reload.
