import { randomUUID } from 'node:crypto';

// Stockage en mémoire, partagé entre toutes les routes API.
// Les tâches sont réinitialisées à chaque redémarrage du serveur.
const store = globalThis.__taskStore ?? (globalThis.__taskStore = []);

export function listTasks() {
  return store;
}

export function createTask(title) {
  const task = { id: randomUUID(), title, completed: false };
  store.push(task);
  return task;
}

export function findTask(id) {
  return store.find((task) => task.id === id);
}

export function deleteTask(id) {
  const index = store.findIndex((task) => task.id === id);
  if (index === -1) return false;
  store.splice(index, 1);
  return true;
}

export function validateTitle(data) {
  const title = data && typeof data.title === 'string' ? data.title.trim() : '';
  return title && title.length <= 120 ? title : null;
}

export async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return undefined;
  }
}

export function jsonError(status, error) {
  return Response.json({ error }, { status });
}
