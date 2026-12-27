import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { CalendarClock, X } from 'lucide-react-native';
import { createElement, useState } from 'react';
import { Platform, Pressable, View, type StyleProp, type ViewStyle } from 'react-native';

import { Field } from '@/components/ui/forms';
import { Button } from '@/components/ui/primitives';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { fromLocalInputValue, roundUpMinutes, toLocalInputValue } from '@/lib/datetime';
import { dateTimeLabel } from '@/lib/format';
import { useTheme } from '@/theme/theme-provider';
import { fonts, radius, TOUCH } from '@/theme/tokens';

/**
 * Date + time picker. `value` / `onChange` use ISO strings (UTC) or null. Web: native `datetime-local` input;
 * Android: date dialog then time dialog; iOS: spinner in a sheet. Pass `clearable` to allow removing the value.
 */
export function DateTimeField({
  label,
  value,
  onChange,
  minimum,
  error,
  hint,
  required,
  clearable,
  placeholder = 'Pick date and time',
  style,
}: {
  label?: string;
  value: string | null;
  onChange: (iso: string | null) => void;
  minimum?: Date;
  error?: string | null;
  hint?: string;
  required?: boolean;
  clearable?: boolean;
  placeholder?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors, name } = useTheme();
  const [iosOpen, setIosOpen] = useState(false);
  const [draft, setDraft] = useState<Date>(() => (value ? new Date(value) : roundUpMinutes(new Date())));

  const shell = (children: React.ReactNode) => (
    <Field label={label} hint={hint} error={error} required={required} style={style}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>{children}</View>
    </Field>
  );

  if (Platform.OS === 'web') {
    return shell(
      <View style={{ flex: 1 }}>
        {createElement('input', {
          type: 'datetime-local',
          value: toLocalInputValue(value),
          min: minimum ? toLocalInputValue(minimum.toISOString()) : undefined,
          'aria-label': label ?? placeholder,
          'aria-invalid': !!error,
          onChange: (e: { target: { value: string } }) => onChange(fromLocalInputValue(e.target.value)),
          style: {
            width: '100%',
            boxSizing: 'border-box',
            minHeight: 48,
            padding: '0 14px',
            borderRadius: radius.field,
            border: `2px solid ${error ? colors.danger : 'transparent'}`,
            background: colors.surface2,
            color: colors.text,
            fontFamily: fonts.regular,
            fontSize: 16,
            colorScheme: name,
          },
        })}
      </View>,
    );
  }

  const openAndroid = () => {
    const start = value ? new Date(value) : roundUpMinutes(new Date());
    DateTimePickerAndroid.open({
      value: start,
      mode: 'date',
      minimumDate: minimum,
      onValueChange: (_e, date) => {
        DateTimePickerAndroid.open({
          value: date,
          mode: 'time',
          is24Hour: false,
          onValueChange: (_e2, time) => {
            const out = new Date(date);
            out.setHours(time.getHours(), time.getMinutes(), 0, 0);
            onChange(out.toISOString());
          },
        });
      },
    });
  };

  const open = () => {
    if (Platform.OS === 'android') openAndroid();
    else {
      setDraft(value ? new Date(value) : roundUpMinutes(new Date()));
      setIosOpen(true);
    }
  };

  return (
    <>
      {shell(
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${label ?? 'Date and time'}: ${value ? dateTimeLabel(value) : 'not set'}`}
            onPress={open}
            style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 14, borderRadius: radius.field, backgroundColor: colors.surface2, borderWidth: 2, borderColor: error ? colors.danger : 'transparent' }}>
            <CalendarClock size={16} color={colors.muted} strokeWidth={1.5} />
            <Text size={16} color={value ? 'text' : 'muted'}>
              {value ? dateTimeLabel(value) : placeholder}
            </Text>
          </Pressable>
          {clearable && value ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Clear date" onPress={() => onChange(null)} style={{ width: TOUCH, height: TOUCH, alignItems: 'center', justifyContent: 'center' }}>
              <X size={16} color={colors.muted} strokeWidth={1.5} />
            </Pressable>
          ) : null}
        </>,
      )}
      {Platform.OS === 'ios' ? (
        <Sheet visible={iosOpen} onClose={() => setIosOpen(false)} title={label ?? 'Date and time'}>
          <DateTimePicker value={draft} mode="datetime" display="spinner" minimumDate={minimum} themeVariant={name} onValueChange={(_e, d) => setDraft(d)} />
          <View style={{ padding: 10 }}>
            <Button
              label="Done"
              full
              onPress={() => {
                onChange(draft.toISOString());
                setIosOpen(false);
              }}
            />
          </View>
        </Sheet>
      ) : null}
    </>
  );
}
