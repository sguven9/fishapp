import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { PROMPTS } from './src/prompts';
import {
  MAX_DEPTH,
  QUESTIONS_PER_DIVE,
  SECONDS_PER_QUESTION,
  TIERS,
  dailyPromptIds,
  dayNumber,
  judge,
  randomPromptIds,
  rareExamples,
  shareText,
  tierInfo,
  todayKey,
  zoneForDepth,
} from './src/game';

const STORAGE_KEY = 'derin-dalis/v1';
const FEEDBACK_MS = 1800;

// ---------- Renk yardımcıları ----------
function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mix(a, b, t) {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  const c = ca.map((v, i) => Math.round(v + (cb[i] - v) * t));
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}
const BANDS = 24;
function mixRgb(a, b, t) {
  const pa = a.match(/\d+/g).map(Number);
  const pb = b.match(/\d+/g).map(Number);
  const c = pa.map((v, i) => Math.round(v + (pb[i] - v) * t));
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}
function oceanColors(depth) {
  const t = Math.min(1, Math.max(0, depth / MAX_DEPTH));
  const eased = Math.sqrt(t);
  return {
    top: mix('#0EA5E9', '#020617', eased),
    bottom: mix('#0369A1', '#000000', eased),
  };
}

// ---------- Kayıt ----------
const EMPTY_STATS = { streak: 0, best: 0, lastDay: null, history: {} };

async function loadStats() {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    return raw ? { ...EMPTY_STATS, ...JSON.parse(raw) } : EMPTY_STATS;
  } catch {
    return EMPTY_STATS;
  }
}
async function saveStats(stats) {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // Kayıt yapılamazsa oyun yine de çalışır.
  }
}

// ---------- Arka plan ----------
function Bubbles({ count = 14 }) {
  const { width, height } = useWindowDimensions();
  const bubbles = useMemo(
    () =>
      Array.from({ length: count }, () => ({
        x: Math.random() * width,
        size: 4 + Math.random() * 12,
        duration: 6000 + Math.random() * 9000,
        delay: Math.random() * 8000,
        anim: new Animated.Value(0),
      })),
    [count, width],
  );

  useEffect(() => {
    const loops = bubbles.map((b) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(b.delay),
          Animated.timing(b.anim, {
            toValue: 1,
            duration: b.duration,
            easing: Easing.linear,
            useNativeDriver: true,
          }),
        ]),
      ),
    );
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [bubbles]);

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {bubbles.map((b, i) => (
        <Animated.View
          key={i}
          style={{
            position: 'absolute',
            left: b.x,
            top: height,
            width: b.size,
            height: b.size,
            borderRadius: b.size / 2,
            borderWidth: 1,
            borderColor: 'rgba(255,255,255,0.45)',
            backgroundColor: 'rgba(255,255,255,0.08)',
            opacity: b.anim.interpolate({ inputRange: [0, 0.1, 0.85, 1], outputRange: [0, 1, 1, 0] }),
            transform: [
              { translateY: b.anim.interpolate({ inputRange: [0, 1], outputRange: [0, -height - 40] }) },
              {
                translateX: b.anim.interpolate({
                  inputRange: [0, 0.25, 0.5, 0.75, 1],
                  outputRange: [0, 8, 0, -8, 0],
                }),
              },
            ],
          }}
        />
      ))}
    </View>
  );
}

function Ocean({ depth, children }) {
  const { top, bottom } = oceanColors(depth);
  return (
    <View style={[styles.fill, { backgroundColor: bottom }]}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {Array.from({ length: BANDS }, (_, i) => (
          <View key={i} style={{ flex: 1, backgroundColor: mixRgb(top, bottom, i / (BANDS - 1)) }} />
        ))}
      </View>
      <Bubbles />
      {children}
    </View>
  );
}

// Küçük, kendi çizimimiz: yuvarlak gövdeli parlak bir deniz canlısı.
function Diver({ size = 72 }) {
  const bob = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, { toValue: 1, duration: 1400, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(bob, { toValue: 0, duration: 1400, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [bob]);
  const s = size;
  return (
    <Animated.View
      style={{
        width: s * 1.6,
        height: s,
        transform: [{ translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [-6, 6] }) }],
      }}
    >
      <View style={{ position: 'absolute', left: 0, top: s * 0.3, width: 0, height: 0, borderTopWidth: s * 0.2, borderBottomWidth: s * 0.2, borderLeftWidth: s * 0.35, borderTopColor: 'transparent', borderBottomColor: 'transparent', borderLeftColor: '#FB7185' }} />
      <View style={{ position: 'absolute', left: s * 0.3, top: 0, width: s * 1.2, height: s * 0.8, borderRadius: s * 0.4, backgroundColor: '#FDA4AF' }} />
      <View style={{ position: 'absolute', left: s * 0.45, top: s * 0.55, width: s * 0.9, height: s * 0.18, borderRadius: s * 0.09, backgroundColor: '#FB7185' }} />
      <View style={{ position: 'absolute', left: s * 1.1, top: s * 0.18, width: s * 0.24, height: s * 0.24, borderRadius: s * 0.12, backgroundColor: '#0F172A' }} />
      <View style={{ position: 'absolute', left: s * 1.18, top: s * 0.22, width: s * 0.08, height: s * 0.08, borderRadius: s * 0.04, backgroundColor: '#FFFFFF' }} />
      {[0, 1, 2].map((i) => (
        <View key={i} style={{ position: 'absolute', left: s * (0.55 + i * 0.22), top: s * 0.78, width: s * 0.05, height: s * 0.2, borderRadius: 2, backgroundColor: '#FB7185' }} />
      ))}
    </Animated.View>
  );
}

function Button({ label, onPress, variant = 'primary', disabled }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        variant === 'ghost' && styles.buttonGhost,
        disabled && { opacity: 0.4 },
        pressed && { transform: [{ scale: 0.97 }] },
      ]}
    >
      <Text style={[styles.buttonText, variant === 'ghost' && styles.buttonGhostText]}>{label}</Text>
    </Pressable>
  );
}

// ---------- Ana ekran ----------
function HomeScreen({ stats, onStart, onPractice }) {
  const day = dayNumber();
  const today = stats.history[todayKey()];
  const [showHelp, setShowHelp] = useState(false);

  return (
    <ScrollView contentContainerStyle={styles.homeContent}>
      <Text style={styles.kicker}>GÜNLÜK BİLGİ OYUNU</Text>
      <Text style={styles.title}>Derin Dalış</Text>
      <Text style={styles.subtitle}>Herkesin aklına gelen cevap seni sığlıkta bırakır.{'\n'}Kimsenin düşünmediği cevap seni dibe indirir.</Text>

      <View style={{ marginVertical: 28 }}>
        <Diver size={70} />
      </View>

      <View style={styles.statsRow}>
        <Stat label="Dalış" value={`#${day}`} />
        <Stat label="Seri" value={`${stats.streak} gün`} />
        <Stat label="Rekor" value={`${stats.best.toLocaleString('tr-TR')} m`} />
      </View>

      {today ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Bugünkü dalışını tamamladın</Text>
          <Text style={styles.bigDepth}>{today.depth.toLocaleString('tr-TR')} m</Text>
          <Text style={styles.cardText}>{zoneForDepth(today.depth)} · Yeni sorular yarın</Text>
          <View style={{ height: 14 }} />
          <Button label="Sonucu paylaş" variant="ghost" onPress={() => Share.share({ message: shareText({ day, results: today.results, depth: today.depth }) })} />
        </View>
      ) : (
        <Button label="Bugünün dalışına başla" onPress={onStart} />
      )}
      <View style={{ height: 12 }} />
      <Button label="Serbest dalış (rastgele sorular)" variant="ghost" onPress={onPractice} />

      <Pressable onPress={() => setShowHelp((v) => !v)} style={{ marginTop: 24 }}>
        <Text style={styles.link}>{showHelp ? 'Kuralları gizle' : 'Nasıl oynanır?'}</Text>
      </Pressable>
      {showHelp && (
        <View style={[styles.card, { marginTop: 12 }]}>
          <Text style={styles.cardText}>
            • Her gün herkese aynı {QUESTIONS_PER_DIVE} soru gelir.{'\n'}
            • Her soru için {SECONDS_PER_QUESTION} saniyen var, tek cevap yazarsın.{'\n'}
            • Doğru cevap ne kadar nadirse o kadar derine inersin (her puan = 10 metre).{'\n'}
            • Yanlış ya da boş cevap 0 metre.{'\n'}
            • En derin dalış: {MAX_DEPTH.toLocaleString('tr-TR')} m.
          </Text>
          <View style={{ height: 10 }} />
          {TIERS.map((t) => (
            <View key={t.name} style={styles.tierRow}>
              <View style={[styles.tierDot, { backgroundColor: t.color }]} />
              <Text style={styles.tierName}>{t.name}</Text>
              <Text style={styles.tierPts}>{t.points * 10} m</Text>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

function Stat({ label, value }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

// ---------- Oyun ekranı ----------
function GameScreen({ promptIds, onDepthChange, onFinish, onQuit }) {
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState('');
  const [results, setResults] = useState([]);
  const [feedback, setFeedback] = useState(null);
  const [remaining, setRemaining] = useState(SECONDS_PER_QUESTION);
  const deadline = useRef(Date.now() + SECONDS_PER_QUESTION * 1000);
  const timerAnim = useRef(new Animated.Value(1)).current;
  const pop = useRef(new Animated.Value(0)).current;
  const inputRef = useRef(null);
  const answerRef = useRef('');
  answerRef.current = answer;

  const depth = results.reduce((sum, r) => sum + r.meters, 0);
  const promptId = promptIds[index];

  useEffect(() => {
    onDepthChange(depth);
  }, [depth, onDepthChange]);

  const submit = useCallback(
    (text) => {
      if (feedback) return;
      const verdict = judge(promptId, text);
      const entry = { promptId, answer: text.trim(), ...verdict };
      setResults((prev) => [...prev, entry]);
      setFeedback(entry);
      timerAnim.stopAnimation();
      pop.setValue(0);
      Animated.spring(pop, { toValue: 1, friction: 5, useNativeDriver: true }).start();
    },
    [feedback, promptId, pop, timerAnim],
  );

  // Soru başladığında sayacı kur.
  useEffect(() => {
    if (feedback) return undefined;
    deadline.current = Date.now() + SECONDS_PER_QUESTION * 1000;
    setRemaining(SECONDS_PER_QUESTION);
    timerAnim.setValue(1);
    Animated.timing(timerAnim, {
      toValue: 0,
      duration: SECONDS_PER_QUESTION * 1000,
      easing: Easing.linear,
      useNativeDriver: false,
    }).start();
    const id = setInterval(() => {
      const left = Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000));
      setRemaining(left);
      if (left <= 0) {
        clearInterval(id);
        submit(answerRef.current);
      }
    }, 200);
    const focus = setTimeout(() => inputRef.current?.focus(), 150);
    return () => {
      clearInterval(id);
      clearTimeout(focus);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, feedback === null]);

  const next = useCallback(() => {
    if (!feedback) return;
    if (index + 1 >= promptIds.length) {
      onFinish(results);
      return;
    }
    setFeedback(null);
    setAnswer('');
    setIndex((i) => i + 1);
  }, [feedback, index, promptIds.length, onFinish, results]);

  // Geri bildirimden sonra otomatik devam.
  useEffect(() => {
    if (!feedback) return undefined;
    const id = setTimeout(next, FEEDBACK_MS);
    return () => clearTimeout(id);
  }, [feedback, next]);

  const info = feedback ? tierInfo(feedback.tier) : null;
  const urgent = remaining <= 5;

  return (
    <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.gameHeader}>
        <Pressable onPress={onQuit} hitSlop={12}>
          <Text style={styles.link}>✕ Çık</Text>
        </Pressable>
        <View style={styles.dots}>
          {promptIds.map((_, i) => {
            const r = results[i];
            const color = r ? tierInfo(r.tier).color : i === index ? '#FFFFFF' : 'rgba(255,255,255,0.25)';
            return <View key={i} style={[styles.dot, { backgroundColor: color }]} />;
          })}
        </View>
        <Text style={styles.depthBadge}>{depth.toLocaleString('tr-TR')} m</Text>
      </View>

      <View style={styles.gameBody}>
        <Text style={styles.qCount}>
          Soru {index + 1} / {QUESTIONS_PER_DIVE}
        </Text>
        <Text style={styles.prompt}>{PROMPTS[promptId].q}</Text>

        <View style={styles.timerTrack}>
          <Animated.View
            style={[
              styles.timerFill,
              {
                backgroundColor: urgent ? '#F87171' : '#5EEAD4',
                width: timerAnim.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }),
              },
            ]}
          />
        </View>
        <Text style={[styles.timerText, urgent && { color: '#FCA5A5' }]}>{remaining} sn</Text>

        {feedback ? (
          <Pressable onPress={next}>
            <Animated.View
              style={[
                styles.feedback,
                { borderColor: info.color, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }] },
              ]}
            >
              <Text style={[styles.feedbackTier, { color: info.color }]}>
                {feedback.tier < 0 ? (feedback.answer ? 'Geçersiz cevap' : 'Süre doldu') : info.name}
              </Text>
              <Text style={styles.feedbackAnswer}>
                {feedback.answer ? `“${feedback.answer}”` : '—'}
                {feedback.label && feedback.label !== feedback.answer.toLocaleLowerCase('tr') ? `  →  ${feedback.label}` : ''}
              </Text>
              <Text style={styles.feedbackMeters}>+{feedback.meters.toLocaleString('tr-TR')} m</Text>
              <Text style={styles.tapHint}>devam etmek için dokun</Text>
            </Animated.View>
          </Pressable>
        ) : (
          <View>
            <TextInput
              ref={inputRef}
              value={answer}
              onChangeText={setAnswer}
              onSubmitEditing={() => answer.trim() && submit(answer)}
              placeholder="Cevabını yaz…"
              placeholderTextColor="rgba(255,255,255,0.45)"
              style={styles.input}
              autoCorrect={false}
              autoCapitalize="none"
              returnKeyType="go"
              maxLength={40}
              blurOnSubmit={false}
            />
            <View style={{ height: 12 }} />
            <Button label="Dal ↓" onPress={() => submit(answer)} disabled={!answer.trim()} />
          </View>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

// ---------- Sonuç ekranı ----------
function ResultScreen({ result, onHome }) {
  const { results, depth, day, practice } = result;
  const counter = useRef(new Animated.Value(0)).current;
  const [shown, setShown] = useState(0);

  useEffect(() => {
    const id = counter.addListener(({ value }) => setShown(Math.round(value)));
    Animated.timing(counter, { toValue: depth, duration: 1600, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    return () => counter.removeListener(id);
  }, [counter, depth]);

  return (
    <ScrollView contentContainerStyle={styles.resultContent}>
      <Text style={styles.kicker}>{practice ? 'SERBEST DALIŞ' : `DALIŞ #${day}`}</Text>
      <Text style={styles.resultDepth}>{shown.toLocaleString('tr-TR')} m</Text>
      <Text style={styles.zone}>{zoneForDepth(depth)}</Text>
      <Text style={styles.squares}>{results.map((r) => tierInfo(r.tier).emoji).join(' ')}</Text>

      <Button label="Sonucu paylaş" onPress={() => Share.share({ message: shareText({ day, results, depth, practice }) })} />
      <View style={{ height: 10 }} />
      <Button label="Ana ekrana dön" variant="ghost" onPress={onHome} />

      <Text style={[styles.cardTitle, { marginTop: 28, alignSelf: 'flex-start' }]}>Cevapların</Text>
      {results.map((r, i) => {
        const info = tierInfo(r.tier);
        return (
          <View key={i} style={styles.resultItem}>
            <View style={styles.resultItemHead}>
              <Text style={styles.resultPrompt}>{PROMPTS[r.promptId].q}</Text>
              <Text style={[styles.resultMeters, { color: info.color }]}>+{r.meters} m</Text>
            </View>
            <Text style={styles.resultAnswer}>
              {r.answer || '—'} <Text style={{ color: info.color }}>· {r.tier < 0 ? (r.answer ? 'geçersiz' : 'süre doldu') : info.name}</Text>
            </Text>
            <Text style={styles.resultHint}>Dipsiz Çukur cevapları: {rareExamples(r.promptId).join(', ')}</Text>
          </View>
        );
      })}
    </ScrollView>
  );
}

// ---------- Uygulama ----------
export default function App() {
  const [stats, setStats] = useState(EMPTY_STATS);
  const [screen, setScreen] = useState('home');
  const [session, setSession] = useState(null);
  const [lastResult, setLastResult] = useState(null);
  const [depth, setDepth] = useState(0);

  useEffect(() => {
    loadStats().then(setStats);
  }, []);

  const start = (practice) => {
    setSession({ practice, day: dayNumber(), promptIds: practice ? randomPromptIds() : dailyPromptIds() });
    setDepth(0);
    setScreen('game');
  };

  const finish = useCallback(
    (results) => {
      const total = results.reduce((s, r) => s + r.meters, 0);
      const result = { results, depth: total, day: session.day, practice: session.practice };
      setLastResult(result);
      setDepth(total);
      setScreen('result');
      if (!session.practice) {
        setStats((prev) => {
          const consecutive = prev.lastDay === session.day - 1;
          const already = prev.lastDay === session.day;
          const next = {
            ...prev,
            streak: already ? prev.streak : consecutive ? prev.streak + 1 : 1,
            best: Math.max(prev.best, total),
            lastDay: session.day,
            history: { ...prev.history, [todayKey()]: { depth: total, results } },
          };
          saveStats(next);
          return next;
        });
      } else {
        setStats((prev) => {
          const next = { ...prev, best: Math.max(prev.best, total) };
          saveStats(next);
          return next;
        });
      }
    },
    [session],
  );

  const home = () => {
    setDepth(0);
    setScreen('home');
  };

  // Seri, dün oynanmadıysa ana ekranda sıfır görünür.
  const shownStats = stats.lastDay !== null && stats.lastDay < dayNumber() - 1 ? { ...stats, streak: 0 } : stats;

  return (
    <Ocean depth={depth}>
      <StatusBar style="light" />
      <View style={styles.safe}>
        {screen === 'home' && <HomeScreen stats={shownStats} onStart={() => start(false)} onPractice={() => start(true)} />}
        {screen === 'game' && session && (
          <GameScreen key={session.promptIds.join('-')} promptIds={session.promptIds} onDepthChange={setDepth} onFinish={finish} onQuit={home} />
        )}
        {screen === 'result' && lastResult && <ResultScreen result={lastResult} onHome={home} />}
      </View>
    </Ocean>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  safe: { flex: 1, paddingTop: Platform.OS === 'web' ? 24 : 56, width: '100%', maxWidth: 560, alignSelf: 'center' },

  homeContent: { alignItems: 'center', paddingHorizontal: 20, paddingBottom: 48 },
  kicker: { color: '#BAE6FD', letterSpacing: 3, fontSize: 12, fontWeight: '700' },
  title: { color: '#FFFFFF', fontSize: 44, fontWeight: '900', marginTop: 6 },
  subtitle: { color: '#E0F2FE', fontSize: 15, textAlign: 'center', marginTop: 10, lineHeight: 22 },

  statsRow: { flexDirection: 'row', gap: 10, marginBottom: 20, alignSelf: 'stretch' },
  stat: { flex: 1, backgroundColor: 'rgba(2,6,23,0.35)', borderRadius: 14, paddingVertical: 12, alignItems: 'center' },
  statValue: { color: '#FFFFFF', fontSize: 18, fontWeight: '800' },
  statLabel: { color: '#BAE6FD', fontSize: 12, marginTop: 2 },

  card: { alignSelf: 'stretch', backgroundColor: 'rgba(2,6,23,0.45)', borderRadius: 18, padding: 18 },
  cardTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  cardText: { color: '#E0F2FE', fontSize: 14, lineHeight: 22 },
  bigDepth: { color: '#FFFFFF', fontSize: 36, fontWeight: '900', marginVertical: 6 },

  button: { alignSelf: 'stretch', backgroundColor: '#FDE68A', borderRadius: 16, paddingVertical: 16, alignItems: 'center' },
  buttonText: { color: '#0F172A', fontSize: 17, fontWeight: '800' },
  buttonGhost: { backgroundColor: 'rgba(255,255,255,0.1)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)' },
  buttonGhostText: { color: '#FFFFFF' },
  link: { color: '#E0F2FE', fontSize: 15, fontWeight: '600' },

  tierRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4 },
  tierDot: { width: 12, height: 12, borderRadius: 6, marginRight: 10 },
  tierName: { color: '#FFFFFF', flex: 1, fontSize: 14 },
  tierPts: { color: '#BAE6FD', fontSize: 14, fontWeight: '700' },

  gameHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20 },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  depthBadge: { color: '#FFFFFF', fontWeight: '800', fontSize: 15, minWidth: 64, textAlign: 'right' },
  gameBody: { flex: 1, justifyContent: 'center', paddingHorizontal: 20, paddingBottom: 40 },
  qCount: { color: '#BAE6FD', fontSize: 13, fontWeight: '700', letterSpacing: 1 },
  prompt: { color: '#FFFFFF', fontSize: 30, fontWeight: '900', marginTop: 8, marginBottom: 20 },
  timerTrack: { height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.15)', overflow: 'hidden' },
  timerFill: { height: '100%', borderRadius: 4 },
  timerText: { color: '#CCFBF1', fontSize: 13, marginTop: 6, marginBottom: 18, fontWeight: '700' },
  input: {
    backgroundColor: 'rgba(2,6,23,0.45)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
    borderRadius: 16,
    paddingHorizontal: 18,
    paddingVertical: 16,
    color: '#FFFFFF',
    fontSize: 20,
  },
  feedback: { backgroundColor: 'rgba(2,6,23,0.6)', borderWidth: 2, borderRadius: 20, padding: 22, alignItems: 'center' },
  feedbackTier: { fontSize: 24, fontWeight: '900' },
  feedbackAnswer: { color: '#FFFFFF', fontSize: 17, marginTop: 8, textAlign: 'center' },
  feedbackMeters: { color: '#FFFFFF', fontSize: 34, fontWeight: '900', marginTop: 8 },
  tapHint: { color: 'rgba(255,255,255,0.5)', fontSize: 12, marginTop: 10 },

  resultContent: { alignItems: 'center', paddingHorizontal: 20, paddingBottom: 48 },
  resultDepth: { color: '#FFFFFF', fontSize: 56, fontWeight: '900', marginTop: 8 },
  zone: { color: '#BAE6FD', fontSize: 16, fontWeight: '700' },
  squares: { fontSize: 26, marginVertical: 20, letterSpacing: 2 },
  resultItem: { alignSelf: 'stretch', backgroundColor: 'rgba(2,6,23,0.45)', borderRadius: 14, padding: 14, marginTop: 10 },
  resultItemHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  resultPrompt: { color: '#BAE6FD', fontSize: 13, fontWeight: '700', flex: 1, marginRight: 8 },
  resultMeters: { fontSize: 15, fontWeight: '900' },
  resultAnswer: { color: '#FFFFFF', fontSize: 17, fontWeight: '700', marginTop: 4 },
  resultHint: { color: 'rgba(224,242,254,0.7)', fontSize: 12, marginTop: 6 },
});
