const databaseName = 'hkid-web-generation-history';
const storeName = 'generations';

function openHistory() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    let blocked = false;
    request.onupgradeneeded = () => {
      request.result.createObjectStore(storeName, { keyPath: 'id', autoIncrement: true });
    };
    request.onblocked = () => {
      blocked = true;
      reject(new Error('Another tab is blocking the history database'));
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const database = request.result;
      // A blocked request can still succeed after its caller has moved on.
      if (blocked) database.close();
      else {
        database.onversionchange = () => database.close();
        resolve(database);
      }
    };
  });
}

async function withStore(mode, operation) {
  const database = await openHistory();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(storeName, mode);
      let result;
      transaction.oncomplete = () => resolve(result);
      transaction.onabort = () => reject(transaction.error ?? new Error('History transaction aborted'));
      try {
        result = operation(transaction.objectStore(storeName));
      } catch (error) {
        transaction.abort();
        reject(error);
      }
    });
  } finally {
    database.close();
  }
}

export async function addGeneration(card, generatedAt = new Date().toISOString()) {
  const entry = { generatedAt, card: structuredClone(card) };
  await withStore('readwrite', store => { store.add(entry); });
}

export async function listGenerations({ limit = Infinity } = {}) {
  return withStore('readonly', store => {
    const page = { count: 0, entries: [] };
    if (limit === Infinity) {
      const all = store.getAll();
      all.onsuccess = () => {
        page.entries = all.result.reverse();
        page.count = page.entries.length;
      };
      return page;
    }

    const count = store.count();
    count.onsuccess = () => {
      page.count = count.result;
      if (!limit || !page.count) return;
      const request = store.openCursor(null, 'prev');
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return;
        page.entries.push(cursor.value);
        if (page.entries.length < limit) cursor.continue();
      };
    };
    return page;
  });
}

export async function clearGenerations() {
  await withStore('readwrite', store => { store.clear(); });
}
