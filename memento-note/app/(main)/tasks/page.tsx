import { getTasks } from '@/app/actions/tasks'
import { TasksView } from '@/components/tasks/tasks-view'

export const dynamic = 'force-dynamic'

export default async function TasksPage() {
  return <TasksView initialTasks={await getTasks()} />
}
