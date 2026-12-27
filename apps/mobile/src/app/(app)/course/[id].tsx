import { ProfessorCourseScreen } from '@/features/professor/ProfessorCourseScreen';
import { StudentCourseScreen } from '@/features/student/StudentCourseScreen';
import { useProfile } from '@/providers/profile-provider';

/** Same URL for both roles: students get the student view, professors/admins the professor view. */
export default function CourseRoute() {
  const { me } = useProfile();
  return me?.role === 'student' ? <StudentCourseScreen /> : <ProfessorCourseScreen />;
}
