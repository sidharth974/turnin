import { CircleAlert, Search, X, type LucideIcon } from 'lucide-react-native';
import { useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import { Platform, Pressable, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';

import { Text } from '@/components/ui/text';
import { useTheme } from '@/theme/theme-provider';
import { fonts, radius, TOUCH } from '@/theme/tokens';

/** Label + control + hint/error wrapper. Use directly around custom controls; TextField/TextArea already include it. */
export function Field({ label, hint, error, required, children, style }: { label?: string; hint?: string; error?: string | null; required?: boolean; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  return (
    <View style={[{ gap: 6 }, style]}>
      {label ? (
        <Text size={13} weight="semibold" color="text2">
          {label}
          {required ? <Text size={13} color="danger"> *</Text> : null}
        </Text>
      ) : null}
      {children}
      {error ? (
        <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
          <CircleAlert size={14} color={colors.danger} strokeWidth={2} />
          <Text size={12.5} color="danger" style={{ flex: 1 }}>
            {error}
          </Text>
        </View>
      ) : hint ? (
        <Text size={12.5} color="muted">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

export type TextFieldProps = Pick<
  TextInputProps,
  'value' | 'onChangeText' | 'placeholder' | 'keyboardType' | 'autoCapitalize' | 'autoComplete' | 'autoCorrect' | 'textContentType' | 'maxLength' | 'editable' | 'onSubmitEditing' | 'returnKeyType' | 'onBlur' | 'onFocus' | 'inputMode'
> & {
  label?: string;
  hint?: string;
  error?: string | null;
  required?: boolean;
  secure?: boolean;
  leadingIcon?: LucideIcon;
  /** Right-side element (e.g. a "Send code" ghost button or unit label). */
  trailing?: ReactNode;
  accessibilityLabel?: string;
  inputRef?: Ref<ComponentRef<typeof TextInput>>;
  /** Large mono-ish digits for one-time codes. */
  code?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** Single-line input: flat surface, accent ring on focus, error text below. Min height 44 (48 default). */
export function TextField({ label, hint, error, required, secure, leadingIcon: Icon, trailing, accessibilityLabel, inputRef, code, style, editable = true, ...input }: TextFieldProps) {
  const { colors } = useTheme();
  const [focus, setFocus] = useState(false);
  return (
    <Field label={label} hint={hint} error={error} required={required} style={style}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          minHeight: 48,
          paddingHorizontal: 14,
          borderRadius: radius.field,
          backgroundColor: colors.surface2,
          borderWidth: 2,
          borderColor: error ? colors.danger : focus ? colors.accentInk : 'transparent',
          opacity: editable ? 1 : 0.6,
        }}>
        {Icon ? <Icon size={18} color={colors.muted} strokeWidth={1.8} /> : null}
        <TextInput
          ref={inputRef}
          {...input}
          editable={editable}
          secureTextEntry={secure}
          accessibilityLabel={accessibilityLabel ?? label ?? input.placeholder}
          accessibilityHint={hint}
          placeholderTextColor={colors.muted}
          onFocus={(e) => {
            setFocus(true);
            input.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocus(false);
            input.onBlur?.(e);
          }}
          style={[
            { flex: 1, color: colors.text, fontFamily: code ? fonts.semibold : fonts.regular, fontSize: code ? 22 : 16, paddingVertical: 10, ...(code ? { letterSpacing: 6 } : null) },
            Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null,
          ]}
        />
        {trailing}
      </View>
    </Field>
  );
}

/** Multi-line input (grows with `minLines`). For long answers use the editor screens' own components instead. */
export function TextArea({ label, hint, error, required, minLines = 4, accessibilityLabel, style, editable = true, ...input }: Omit<TextFieldProps, 'secure' | 'leadingIcon' | 'trailing' | 'code' | 'inputRef' | 'returnKeyType'> & { minLines?: number }) {
  const { colors } = useTheme();
  const [focus, setFocus] = useState(false);
  return (
    <Field label={label} hint={hint} error={error} required={required} style={style}>
      <TextInput
        {...input}
        multiline
        editable={editable}
        textAlignVertical="top"
        accessibilityLabel={accessibilityLabel ?? label ?? input.placeholder}
        placeholderTextColor={colors.muted}
        onFocus={(e) => {
          setFocus(true);
          input.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocus(false);
          input.onBlur?.(e);
        }}
        style={[
          {
            minHeight: minLines * 22 + 24,
            paddingHorizontal: 14,
            paddingVertical: 12,
            borderRadius: radius.field,
            backgroundColor: colors.surface2,
            color: colors.text,
            fontFamily: fonts.regular,
            fontSize: 16,
            lineHeight: 22,
            borderWidth: 2,
            borderColor: error ? colors.danger : focus ? colors.accentInk : 'transparent',
            opacity: editable ? 1 : 0.6,
          },
          Platform.OS === 'web' ? ({ outlineStyle: 'none', resize: 'vertical' } as object) : null,
        ]}
      />
    </Field>
  );
}

/** Rounded search box with a clear button. */
export function SearchField({ value, onChangeText, placeholder = 'Search', style }: { value: string; onChangeText: (v: string) => void; placeholder?: string; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: TOUCH, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.surface2 }, style]}>
      <Search size={18} color={colors.muted} strokeWidth={1.8} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        accessibilityLabel={placeholder}
        returnKeyType="search"
        autoCapitalize="none"
        autoCorrect={false}
        style={[{ flex: 1, color: colors.text, fontFamily: fonts.regular, fontSize: 15, paddingVertical: 8 }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null]}
      />
      {value ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={10} onPress={() => onChangeText('')}>
          <X size={18} color={colors.muted} strokeWidth={1.8} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** Segmented control (2-4 short options). Selected segment is a raised surface, not accent: it is a filter, not an action. */
export function Segmented<T extends string>({ options, value, onChange, accessibilityLabel }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; accessibilityLabel?: string }) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="tablist" accessibilityLabel={accessibilityLabel} style={{ flexDirection: 'row', backgroundColor: colors.surface2, borderRadius: radius.pill, padding: 3 }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityLabel={o.label}
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={{ flex: 1, minHeight: 38, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: on ? colors.surface : 'transparent' }}>
            <Text size={13} weight={on ? 'semibold' : 'medium'} color={on ? 'text' : 'muted'}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
