import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Field, Segmented, TextArea, TextField } from '@/components/ui/forms';
import { Button, HAIRLINE } from '@/components/ui/primitives';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { useTheme } from '@/theme/theme-provider';
import { COURSE_COLOR_IDS, courseColor, courseColors } from '@/theme/tokens';
import { useSaveCourse, type CourseFull } from '@/lib/api/posts';
import { errorMessage } from '@/lib/errors';
import { useToast } from '@/providers/toast-provider';

/** Create or edit a course: code, title, term, colour, enrollment mode, regrade window. */
export function CourseFormSheet({ visible, onClose, course, onSaved }: { visible: boolean; onClose: () => void; course?: CourseFull | null; onSaved?: (id: string) => void }) {
  const toast = useToast();
  const { colors } = useTheme();
  const save = useSaveCourse();
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [term, setTerm] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState<string>(COURSE_COLOR_IDS[0]);
  const [mode, setMode] = useState<'roster' | 'code'>('roster');
  const [window, setWindow] = useState('7');
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    /* eslint-disable react-hooks/set-state-in-effect */
    setCode(course?.code ?? '');
    setTitle(course?.title ?? '');
    setTerm(course?.term ?? '');
    setDescription(course?.description ?? '');
    setColor(course?.color ? courseColor(course.color).id : COURSE_COLOR_IDS[0]);
    setMode(course?.enrollment_mode ?? 'roster');
    setWindow(String(course?.regrade_window_days ?? 7));
    setErr(null);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [visible, course]);

  const days = Number(window);
  const valid = code.trim().length > 0 && title.trim().length > 0 && Number.isInteger(days) && days >= 0 && days <= 60;
  const submit = async () => {
    setErr(null);
    try {
      const id = await save.mutateAsync({ id: course?.id, form: { code, title, term, description, color, enrollment_mode: mode, regrade_window_days: days } });
      toast.success(course ? 'Course updated' : 'Course created');
      onClose();
      onSaved?.(id);
    } catch (e) {
      setErr(errorMessage(e));
    }
  };
  return (
    <Sheet visible={visible} onClose={onClose} title={course ? 'Edit course' : 'New course'}>
      <View style={{ gap: 12, padding: 10 }}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <TextField style={{ flex: 1 }} label="Code" value={code} onChangeText={setCode} placeholder="CS101" autoCapitalize="characters" maxLength={24} required />
          <TextField style={{ flex: 1 }} label="Term" value={term} onChangeText={setTerm} placeholder="Spring 2026" maxLength={40} />
        </View>
        <TextField label="Title" value={title} onChangeText={setTitle} placeholder="Introduction to Programming" maxLength={160} required />
        <TextArea label="Description" value={description} onChangeText={setDescription} minLines={2} placeholder="What this course covers" />
        <Field label="Colour">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {COURSE_COLOR_IDS.map((c) => (
              <Pressable key={c} accessibilityRole="radio" accessibilityState={{ selected: c === color }} accessibilityLabel={`Colour ${c}`} onPress={() => setColor(c)} style={{ width: 44, height: 44, borderRadius: 22, borderWidth: HAIRLINE, borderColor: c === color ? colors.text : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: courseColors.light[c].solid }} />
              </Pressable>
            ))}
          </View>
        </Field>
        <Field label="Who can join" hint={mode === 'roster' ? 'Only students on your roster. They are added automatically when they sign in with the email or phone you listed.' : 'Students on the roster plus anyone with the join code.'}>
          <Segmented accessibilityLabel="Enrollment mode" options={[{ value: 'roster', label: 'Roster only' }, { value: 'code', label: 'Roster + join code' }]} value={mode} onChange={setMode} />
        </Field>
        <TextField label="Regrade window (days)" value={window} onChangeText={setWindow} keyboardType="number-pad" hint="How long after grades are published students can ask for a regrade." maxLength={2} />
        {err ? (
          <Text variant="meta" color="danger" accessibilityRole="alert">
            {err}
          </Text>
        ) : null}
        <Button label={course ? 'Save changes' : 'Create course'} onPress={submit} loading={save.isPending} disabled={!valid} full />
      </View>
    </Sheet>
  );
}
