import { useEffect, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Python } from 'python-mobile-react-native';
import { checks } from './selfTest';

type Outcome = { name: string; ok: boolean; detail: string };

/** Writes to the system log, which scripts/self-test.js reads. */
function log(line: string) {
  if (Platform.OS === 'ios') {
    // React Native leaves `console.log` out of release builds for iOS, but Python's `print` works.
    Python.call('builtins', 'print', [line]).catch(console.error);
  } else {
    console.log(line);
  }
}

/** Runs all checks and shows their results. */
export default function App() {
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);

  useEffect(() => {
    let isCurrent = true;
    const add = (outcome: Outcome) => {
      if (isCurrent) setOutcomes((others) => [...others, outcome]);
    };
    (async () => {
      let failed = 0;
      for (const { name, run } of checks) {
        const outcome = await run().then(
          (detail) => ({ name, ok: true, detail }),
          (error: unknown) => ({ name, ok: false, detail: String(error) })
        );
        if (!outcome.ok) failed += 1;
        log(
          `[self-test] ${outcome.ok ? 'PASS' : 'FAIL'} ${name}: ${outcome.detail}`
        );
        add(outcome);
      }
      log(
        `[self-test] DONE ${checks.length - failed} passed, ${failed} failed`
      );
    })();
    return () => {
      isCurrent = false;
    };
  }, []);

  const passed = outcomes.filter(({ ok }) => ok).length;
  return (
    <View style={styles.screen}>
      <Text style={styles.title}>
        {passed} of {checks.length} checks passed
      </Text>
      <ScrollView>
        {outcomes.map(({ name, ok, detail }) => (
          <View key={name} style={styles.row}>
            <Text style={ok ? styles.passed : styles.failed}>
              {ok ? '✓' : '✗'} {name}
            </Text>
            <Text style={styles.detail}>{detail}</Text>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    paddingTop: 64,
    paddingHorizontal: 16,
    backgroundColor: '#fff',
  },
  title: { fontSize: 22, fontWeight: '600', marginBottom: 12, color: '#111' },
  row: { paddingVertical: 6 },
  passed: { fontSize: 16, color: '#15803d' },
  failed: { fontSize: 16, color: '#b91c1c' },
  detail: { fontSize: 13, color: '#555' },
});
