import { ProfessorAssignmentScreen } from '@/features/professor/ProfessorAssignmentScreen';
import { StudentAssignmentScreen } from '@/features/student/StudentAssignmentScreen';
import { useProfile } from '@/providers/profile-provider';

/** Same URL for both roles: students get the student view, professors/admins the professor view. */
export default function AssignmentRoute() {
  const { me } = useProfile();
  return me?.role === 'student' ? <StudentAssignmentScreen /> : <ProfessorAssignmentScreen />;
}
