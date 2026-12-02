/* Purchase evidence stays in this browser. Records are keyed by profile, basket, trip and product. */
(function (root) {
  "use strict";
  let connection;
  function database() {
    if (!connection) {
      connection = new Promise((resolve, reject) => {
        const request = root.indexedDB.open("prepwise-purchase-photos", 1);
        request.onupgradeneeded = () => request.result.createObjectStore("photos");
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
        request.onblocked = () => reject(new Error("Purchase photo storage is blocked."));
      }).catch(error => {
        connection = null;
        throw error;
      });
    }
    return connection;
  }
  async function access(mode, operation) {
    const db = await database();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("photos", mode);
      const request = operation(tx.objectStore("photos"));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error || new Error("Purchase photo storage failed."));
    });
  }
  root.PWPurchasePhotos = {
    get: key => access("readonly", store => store.get(key)),
    put: (key, photo) => access("readwrite", store => store.put(photo, key)),
    remove: key => access("readwrite", store => store.delete(key))
  };
})(typeof self !== "undefined" ? self : this);
