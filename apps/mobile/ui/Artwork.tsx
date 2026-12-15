import { Text, View } from 'react-native';
import type { Idea } from '@muse/design';

export function Artwork({ item, width }: { item: Idea; width: number }) {
  const unit = width / 250;
  const { id, ink, bg, accent, paper, print, style, lines, height } = item;
  function text(label: string, size: number, color = ink, bold = false) {
    return (
      <Text
        key={label}
        allowFontScaling={false}
        numberOfLines={1}
        style={{
          fontSize: size * unit,
          lineHeight: size * 1.36 * unit,
          color,
          fontWeight: bold ? '600' : '400',
        }}
      >
        {label}
      </Text>
    );
  }
  const tiles = (h: number) => (
    <View style={{ flexDirection: 'row', gap: 8 * unit }}>
      {[ink, accent].map((color) => (
        <View
          key={color}
          style={{ flex: 1, height: h * unit, borderRadius: 8 * unit, backgroundColor: color }}
        />
      ))}
    </View>
  );
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={{
        width,
        height: height * unit,
        padding: 20 * unit,
        borderRadius: 12,
        overflow: 'hidden',
        backgroundColor: bg,
        gap: 10 * unit,
      }}
    >
      {text(id, 15)}
      <View>{lines.map((line) => text(line, 20, ink, true))}</View>
      {text(item.subtitle, 12)}
      {style === 'chart' ? (
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'flex-end', gap: 8 * unit }}>
          {[40, 70, 28, 58, 90, 46, 78, 32].map((h) => (
            <View
              key={h}
              style={{ height: h * unit, borderRadius: 4 * unit, backgroundColor: ink, flex: 1 }}
            />
          ))}
        </View>
      ) : style === 'palette' ? (
        tiles(62)
      ) : (
        <View
          style={{
            backgroundColor: paper,
            borderRadius: 12 * unit,
            padding: 12 * unit,
            gap: 8 * unit,
          }}
        >
          {style === 'daily' ? (
            <>
              {text(id === 'juniper' ? 'Today, just for you' : 'New collection', 14, print)}
              {tiles(44)}
            </>
          ) : (
            <>
              {text('09:00   Design review', 13, print)}
              {text('11:00   Focus time', 13, print)}
            </>
          )}
        </View>
      )}
    </View>
  );
}
