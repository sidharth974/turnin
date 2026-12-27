import { SubmissionReviewScreen } from '@/features/professor/SubmissionReviewScreen';
import { MySubmissionScreen } from '@/features/student/MySubmissionScreen';
import { useProfile } from '@/providers/profile-provider';

/** Same URL for both roles: students get the student view, professors/admins the professor view. */
export default function SubmissionRoute() {
  const { me } = useProfile();
  return me?.role === 'student' ? <MySubmissionScreen /> : <SubmissionReviewScreen />;
}
