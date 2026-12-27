import { Linking, Platform, View, type StyleProp, type ViewStyle } from 'react-native';

import { Text } from '@/components/ui/text';
import { parseBlocks, type Block, type Inline } from '@/lib/markdownish';
import { useTheme } from '@/theme/theme-provider';
import { radius } from '@/theme/tokens';

const open = (href: string) => {
  if (Platform.OS === 'web' && typeof window !== 'undefined') window.open(href, '_blank', 'noopener,noreferrer');
  else void Linking.openURL(href);
};

function Inlines({ nodes, base }: { nodes: Inline[]; base?: 'bold' | 'italic' }) {
  const { colors } = useTheme();
  return (
    <>
      {nodes.map((n, i) => {
        switch (n.t) {
          case 'text':
            return n.v;
          case 'bold':
            return (
              <Text key={i} weight="bold" style={base === 'italic' ? { fontStyle: 'italic' } : undefined}>
                <Inlines nodes={n.v} base="bold" />
              </Text>
            );
          case 'italic':
            return (
              <Text key={i} weight={base === 'bold' ? 'bold' : 'regular'} style={{ fontStyle: 'italic' }}>
                <Inlines nodes={n.v} base="italic" />
              </Text>
            );
          case 'code':
            return (
              <Text key={i} size={13.5} style={{ fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'ui-monospace, SFMono-Regular, Menlo, monospace' }), backgroundColor: colors.surface2 }}>
                {` ${n.v} `}
              </Text>
            );
          case 'link':
            return (
              <Text key={i} color="accentInk" accessibilityRole="link" onPress={() => open(n.href)} style={{ textDecorationLine: 'underline' }}>
                {n.v}
              </Text>
            );
        }
      })}
    </>
  );
}

function BlockView({ b }: { b: Block }) {
  const { colors } = useTheme();
  switch (b.t) {
    case 'p':
      return (
        <Text variant="body" color="text2">
          <Inlines nodes={b.v} />
        </Text>
      );
    case 'h':
      return (
        <Text variant={b.level === 1 ? 'section' : 'rowTitle'} accessibilityRole="header" style={{ marginTop: 4 }}>
          <Inlines nodes={b.v} />
        </Text>
      );
    case 'ul':
    case 'ol':
      return (
        <View style={{ gap: 4 }}>
          {b.items.map((it, i) => (
            <View key={i} style={{ flexDirection: 'row', gap: 8, paddingLeft: 4 }}>
              <Text variant="body" color="muted" style={{ minWidth: 18 }}>
                {b.t === 'ul' ? '\u2022' : `${i + 1}.`}
              </Text>
              <Text variant="body" color="text2" style={{ flex: 1 }}>
                <Inlines nodes={it} />
              </Text>
            </View>
          ))}
        </View>
      );
    case 'code':
      return (
        <View style={{ backgroundColor: colors.surface2, borderRadius: radius.field, padding: 12 }}>
          <Text size={13} lineHeight={19} selectable style={{ fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'ui-monospace, SFMono-Regular, Menlo, monospace' }) }}>
            {b.v}
          </Text>
        </View>
      );
  }
}

/** Renders professor-written text: bold, italic, code, lists, headings, links. Never interprets HTML. */
export function Markdownish({ text, style }: { text: string | null | undefined; style?: StyleProp<ViewStyle> }) {
  if (!text?.trim()) return null;
  return (
    <View style={[{ gap: 10 }, style]}>
      {parseBlocks(text).map((b, i) => (
        <BlockView key={i} b={b} />
      ))}
    </View>
  );
}

