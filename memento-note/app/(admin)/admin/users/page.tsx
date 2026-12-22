import { auth } from '@/auth'
import { getUsers } from '@/app/actions/admin'
import { UserList } from '../user-list'

export default async function AdminUsersPage() {
  const [users, session] = await Promise.all([getUsers(), auth()])
  return <UserList users={users} currentUserId={session?.user?.id} />
}
