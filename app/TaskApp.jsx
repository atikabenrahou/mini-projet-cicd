'use client';

import { useEffect, useState } from 'react';

async function request(path, options) {
  const response = await fetch(path, options);
  if (!response.ok) {
    const result = await response.json();
    throw new Error(result.error || 'Une erreur est survenue.');
  }
  return response.status === 204 ? null : response.json();
}

export default function App() {
  const [tasks, setTasks] = useState([]);
  const [title, setTitle] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    request('/api/tasks')
      .then(setTasks)
      .catch((loadError) => setError(loadError.message))
      .finally(() => setLoading(false));
  }, []);

  async function addTask(event) {
    event.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) return;

    try {
      const task = await request('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: trimmedTitle }),
      });
      setTasks((currentTasks) => [...currentTasks, task]);
      setTitle('');
      setError('');
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function toggleTask(task) {
    try {
      const updatedTask = await request(`/api/tasks/${task.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ completed: !task.completed }),
      });
      setTasks((currentTasks) =>
        currentTasks.map((currentTask) =>
          currentTask.id === task.id ? updatedTask : currentTask,
        ),
      );
      setError('');
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  async function deleteTask(id) {
    try {
      await request(`/api/tasks/${id}`, { method: 'DELETE' });
      setTasks((currentTasks) => currentTasks.filter((task) => task.id !== id));
      setError('');
    } catch (requestError) {
      setError(requestError.message);
    }
  }

  const completedCount = tasks.filter((task) => task.completed).length;

  return (
    <main className="app-shell">
      <section className="task-card" aria-labelledby="page-title">
        <p className="eyebrow">Mon espace</p>
        <h1 id="page-title">Mes tâches</h1>
        <p className="subtitle">Une petite étape à la fois.</p>

        <form className="task-form" onSubmit={addTask}>
          <label className="visually-hidden" htmlFor="task-title">
            Nouvelle tâche
          </label>
          <input
            id="task-title"
            maxLength="120"
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Ex. préparer le projet"
            value={title}
          />
          <button type="submit">Ajouter</button>
        </form>

        {error && <p className="error-message" role="alert">{error}</p>}

        <div className="list-heading">
          <h2>À faire</h2>
          <span>{completedCount}/{tasks.length} terminée{completedCount === 1 ? '' : 's'}</span>
        </div>

        {loading ? (
          <p className="empty-state">Chargement des tâches...</p>
        ) : tasks.length === 0 ? (
          <p className="empty-state">Aucune tâche pour le moment. Ajoutez-en une !</p>
        ) : (
          <ul className="task-list">
            {tasks.map((task) => (
              <li className={task.completed ? 'task-item completed' : 'task-item'} key={task.id}>
                <label>
                  <input
                    checked={task.completed}
                    onChange={() => toggleTask(task)}
                    type="checkbox"
                  />
                  <span>{task.title}</span>
                </label>
                <button
                  aria-label={`Supprimer ${task.title}`}
                  className="delete-button"
                  onClick={() => deleteTask(task.id)}
                  type="button"
                >
                  Supprimer
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
