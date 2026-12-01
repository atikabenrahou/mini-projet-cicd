import { deleteTask, findTask, jsonError, readJson } from '../../../../lib/tasks';

export const dynamic = 'force-dynamic';

export async function PATCH(request, { params }) {
  const { id } = await params;
  const task = findTask(id);
  if (!task) return jsonError(404, 'Task not found');

  const data = await readJson(request);
  if (data === undefined) return jsonError(400, 'Invalid JSON body');
  if (!data || typeof data.completed !== 'boolean') {
    return jsonError(400, 'Completed must be a boolean');
  }

  task.completed = data.completed;
  return Response.json(task);
}

export async function DELETE(_request, { params }) {
  const { id } = await params;
  if (!deleteTask(id)) return jsonError(404, 'Task not found');
  return new Response(null, { status: 204 });
}
