import { product } from '@muse/contracts';
import { StyleSheet, Text, View } from 'react-native';

export default function App() {
  return (
    <View style={styles.root}>
      <Text accessibilityRole="header">{product}</Text>
      <Text>Mobile workspace · CP3.1</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: 'white' },
});
