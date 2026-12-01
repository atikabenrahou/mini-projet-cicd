import { createTask, jsonError, listTasks, readJson, validateTitle } from '../../../lib/tasks';

export const dynamic = 'force-dynamic';

export function GET() {
  return Response.json(listTasks());
}

export async function POST(request) {
  const data = await readJson(request);
  if (data === undefined) return jsonError(400, 'Invalid JSON body');

  const title = validateTitle(data);
  if (!title) return jsonError(400, 'Title must contain between 1 and 120 characters');

  return Response.json(createTask(title), { status: 201 });
}
