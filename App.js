import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import * as Clipboard from 'expo-clipboard';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator, Alert, BackHandler, FlatList, Image, KeyboardAvoidingView, Linking, Platform,
  RefreshControl, ScrollView, Share, StatusBar as RNStatusBar, StyleSheet, Text, TextInput,
  TouchableOpacity, View,
} from 'react-native';

const SUPABASE_URL = 'https://garvtqliwpupojbaenxi.supabase.co';
const SUPABASE_KEY = 'sb_publishable_AppWQPoqiVBcb_468gbAsw_Z-LSvFmb';
// Web page used for share links
const WEB_URL = 'https://zyld-store.vercel.app';

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
});

const C = { bg: '#0D0D0F', card: '#17171B', line: '#2A2A30', gold: '#E4C25B', cream: '#F6F2E6', dim: '#8D8A83', red: '#E5645A' };
const mb = (b) => (b / 1048576).toFixed(1) + ' MB';
const linkOf = (id) => `${WEB_URL}/?id=${id}`;

async function api(body) {
  const { data } = await supabase.auth.getSession();
  const headers = { 'Content-Type': 'application/json', apikey: SUPABASE_KEY };
  if (data.session) headers.Authorization = `Bearer ${data.session.access_token}`;
  const res = await fetch(`${SUPABASE_URL}/functions/v1/zyld`, { method: 'POST', headers, body: JSON.stringify(body) });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(out.error || 'Something went wrong');
  return out;
}
const oops = (e) => Alert.alert('ZYLD', e.message || String(e));

function Btn({ title, onPress, kind, disabled }) {
  return (
    <TouchableOpacity onPress={onPress} disabled={disabled}
      style={[s.btn, kind === 'ghost' && s.ghost, kind === 'danger' && s.danger, disabled && { opacity: 0.5 }]}>
      <Text style={[s.btnText, kind === 'ghost' && { color: C.cream }, kind === 'danger' && { color: C.red }]}>{title}</Text>
    </TouchableOpacity>
  );
}
const Input = (p) => <TextInput placeholderTextColor={C.dim} {...p} style={[s.input, p.multiline && { height: 90, textAlignVertical: 'top' }]} />;

function Auth() {
  const [signup, setSignup] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  async function go() {
    if (signup && !name.trim()) return oops(new Error('Enter your name'));
    setBusy(true);
    const creds = { email: email.trim(), password };
    const { data, error } = signup
      ? await supabase.auth.signUp({ ...creds, options: { data: { name: name.trim() } } })
      : await supabase.auth.signInWithPassword(creds);
    setBusy(false);
    if (error) return oops(error);
    if (signup && !data.session) Alert.alert('ZYLD', 'Check your email to confirm, then login.');
  }

  return (
    <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
      <Text style={s.h1}>{signup ? 'Create account' : 'Login'}</Text>
      <Text style={s.dim}>Login to upload and manage your APKs</Text>
      {signup && <Input placeholder="Your name" value={name} onChangeText={setName} />}
      <Input placeholder="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
      <Input placeholder="Password (6+ characters)" value={password} onChangeText={setPassword} secureTextEntry />
      <Btn title={busy ? 'Please wait…' : signup ? 'Sign up' : 'Login'} onPress={go} disabled={busy} />
      <Btn kind="ghost" title={signup ? 'I already have an account' : 'New here? Create account'} onPress={() => setSignup(!signup)} />
    </ScrollView>
  );
}

function List({ mine, user, admin, open }) {
  const [apps, setApps] = useState([]);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    let query = supabase.from('apps').select('*').eq('status', 'ready').order('created_at', { ascending: false }).limit(100);
    if (mine) query = query.eq('owner', user.id);
    else {
      query = query.eq('visibility', 'public');
      if (!admin) query = query.eq('hidden', false);
    }
    if (q.trim()) query = query.ilike('name', `%${q.trim()}%`);
    const { data, error } = await query;
    setLoading(false);
    if (error) return oops(error);
    setApps(data);
  }, [mine, user, admin, q]);

  useEffect(() => { const t = setTimeout(load, 300); return () => clearTimeout(t); }, [load]);

  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: 16 }}><Input placeholder="Search apps" value={q} onChangeText={setQ} /></View>
      <FlatList
        data={apps}
        keyExtractor={(a) => a.id}
        contentContainerStyle={{ padding: 16 }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={C.gold} />}
        ListEmptyComponent={!loading && <Text style={[s.dim, { textAlign: 'center', marginTop: 40 }]}>{mine ? 'You have not uploaded anything yet' : 'No apps yet'}</Text>}
        renderItem={({ item }) => (
          <TouchableOpacity style={s.card} onPress={() => open(item)}>
            <View style={s.avatar}><Text style={s.avatarText}>{item.name[0].toUpperCase()}</Text></View>
            <View style={{ flex: 1 }}>
              <Text style={s.title} numberOfLines={1}>{item.name}</Text>
              <Text style={s.dim} numberOfLines={1}>{item.developer} · {mb(item.size_bytes)}</Text>
            </View>
            {mine && <Text style={s.tag}>{item.hidden ? 'Hidden' : item.visibility === 'private' ? 'Private' : 'Public'}</Text>}
          </TouchableOpacity>
        )}
      />
    </View>
  );
}

function Detail({ app, user, admin, back }) {
  const [a, setA] = useState(app);
  const [busy, setBusy] = useState(false);
  const mine = user && a.owner === user.id;
  const run = async (fn) => { setBusy(true); try { await fn(); } catch (e) { oops(e); } setBusy(false); };

  const download = () => run(async () => { const { url } = await api({ action: 'download', id: a.id }); await Linking.openURL(url); });
  const toggle = () => run(async () => {
    const visibility = a.visibility === 'public' ? 'private' : 'public';
    const { error } = await supabase.from('apps').update({ visibility }).eq('id', a.id);
    if (error) throw error;
    setA({ ...a, visibility });
  });
  const remove = () => Alert.alert('Delete app?', a.name, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: () => run(async () => { await api({ action: 'delete', id: a.id }); back(); }) },
  ]);
  const report = () => run(async () => {
    if (!user) throw new Error('Login to report an app');
    const { error } = await supabase.from('reports').insert({ app_id: a.id });
    if (error && error.code !== '23505') throw error;
    Alert.alert('ZYLD', 'Report sent. Thank you.');
  });

  return (
    <ScrollView contentContainerStyle={s.page}>
      <TouchableOpacity onPress={back}><Text style={s.back}>‹ Back</Text></TouchableOpacity>
      <View style={[s.avatar, { width: 80, height: 80, borderRadius: 20 }]}><Text style={[s.avatarText, { fontSize: 36 }]}>{a.name[0].toUpperCase()}</Text></View>
      <Text style={s.h1}>{a.name}</Text>
      <Text style={s.dim}>{a.developer} · v{a.version} · {mb(a.size_bytes)} · {a.downloads} downloads</Text>
      {!!a.description && <Text style={s.body}>{a.description}</Text>}
      <Btn title={busy ? 'Please wait…' : 'Download APK'} onPress={download} disabled={busy} />
      {a.visibility === 'public' && <>
        <Btn kind="ghost" title="Share link" onPress={() => Share.share({ message: `${a.name} - ${linkOf(a.id)}` })} />
        <Btn kind="ghost" title="Copy link" onPress={async () => { await Clipboard.setStringAsync(linkOf(a.id)); Alert.alert('ZYLD', 'Link copied'); }} />
      </>}
      {a.visibility === 'private' && <Text style={s.dim}>Private: only you can see and download this.</Text>}
      {mine && <Btn kind="ghost" title={a.visibility === 'public' ? 'Make private' : 'Make public'} onPress={toggle} disabled={busy} />}
      {(mine || admin) && <Btn kind="danger" title="Delete" onPress={remove} disabled={busy} />}
      {admin && a.hidden && <Btn kind="ghost" title="Unhide (admin)" onPress={() => run(async () => { await api({ action: 'unhide', id: a.id }); setA({ ...a, hidden: false }); })} />}
      {!mine && <Btn kind="ghost" title="Report this app" onPress={report} disabled={busy} />}
      <Text style={[s.dim, { marginTop: 16, fontSize: 12 }]}>ZYLD does not scan APKs for viruses. Install only apps from people you trust.</Text>
    </ScrollView>
  );
}

function Upload({ done }) {
  const [file, setFile] = useState(null);
  const [name, setName] = useState('');
  const [version, setVersion] = useState('1.0');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState('public');
  const [progress, setProgress] = useState(null);

  async function pick() {
    const r = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
    if (r.canceled) return;
    const f = r.assets[0];
    if (!f.name.toLowerCase().endsWith('.apk')) return oops(new Error('Choose a .apk file'));
    const info = await FileSystem.getInfoAsync(f.uri);
    setFile({ ...f, size: info.size });
    if (!name) setName(f.name.replace(/\.apk$/i, ''));
  }

  async function upload() {
    if (!file) return oops(new Error('Choose an APK first'));
    if (!name.trim()) return oops(new Error('Enter the app name'));
    setProgress(0);
    let id;
    try {
      const start = await api({ action: 'start', name, version, description, visibility, size: file.size });
      id = start.id;
      const task = FileSystem.createUploadTask(start.uploadUrl, file.uri, {
        httpMethod: 'PUT',
        uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
        headers: { 'Content-Type': 'application/vnd.android.package-archive' },
      }, (p) => setProgress(p.totalBytesSent / p.totalBytesExpectedToSend));
      const res = await task.uploadAsync();
      if (res.status !== 200) throw new Error(`Upload failed (${res.status})`);
      await api({ action: 'finish', id });
      Alert.alert('ZYLD', 'Uploaded!');
      done();
    } catch (e) {
      if (id) await api({ action: 'delete', id }).catch(() => {});
      setProgress(null);
      oops(e);
    }
  }

  const busy = progress !== null;
  return (
    <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
      <Text style={s.h1}>Publish APK</Text>
      <Btn kind="ghost" title={file ? `${file.name} (${mb(file.size)})` : 'Choose APK file (max 200 MB)'} onPress={pick} disabled={busy} />
      <Input placeholder="App name" value={name} onChangeText={setName} maxLength={60} />
      <Input placeholder="Version" value={version} onChangeText={setVersion} maxLength={20} />
      <Input placeholder="Description" value={description} onChangeText={setDescription} multiline maxLength={1000} />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {['public', 'private'].map((v) => (
          <TouchableOpacity key={v} onPress={() => setVisibility(v)} style={[s.choice, visibility === v && { borderColor: C.gold }]}>
            <Text style={{ color: visibility === v ? C.gold : C.dim, fontWeight: '700' }}>{v === 'public' ? 'Public' : 'Private'}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <Text style={s.dim}>{visibility === 'public' ? 'Everyone can see and download it.' : 'Only you can see and download it.'}</Text>
      {busy
        ? <View style={{ marginTop: 16 }}><ActivityIndicator color={C.gold} /><Text style={[s.dim, { textAlign: 'center' }]}>Uploading {Math.round(progress * 100)}%. Keep the app open.</Text></View>
        : <Btn title="Publish" onPress={upload} />}
    </ScrollView>
  );
}

export default function App() {
  const [tab, setTab] = useState('store');
  const [user, setUser] = useState(null);
  const [admin, setAdmin] = useState(false);
  const [detail, setDetail] = useState(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setUser(data.session?.user ?? null));
    const { data } = supabase.auth.onAuthStateChange((_e, session) =>
      setUser((old) => (old?.id === session?.user?.id ? old : session?.user ?? null)));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    setAdmin(false);
    if (user) supabase.from('admins').select('user_id').eq('user_id', user.id).maybeSingle().then(({ data }) => setAdmin(!!data));
  }, [user]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (detail) { setDetail(null); return true; }
      if (tab !== 'store') { setTab('store'); return true; }
      return false;
    });
    return () => sub.remove();
  }, [detail, tab]);

  let screen;
  if (detail) screen = <Detail key={detail.id} app={detail} user={user} admin={admin} back={() => setDetail(null)} />;
  else if (tab === 'store') screen = <List key="store" user={user} admin={admin} open={setDetail} />;
  else if (!user) screen = <Auth />;
  else if (tab === 'upload') screen = <Upload done={() => setTab('mine')} />;
  else screen = (
    <View style={{ flex: 1 }}>
      <List key="mine" mine user={user} open={setDetail} />
      <View style={{ paddingHorizontal: 16 }}><Btn kind="ghost" title={`Logout (${user.email})`} onPress={() => supabase.auth.signOut()} /></View>
    </View>
  );

  return (
    <KeyboardAvoidingView style={s.root} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <StatusBar style="light" />
      <View style={s.header}>
        <Image source={require('./logo.png')} style={{ width: 34, height: 34 }} />
        <Text style={s.brand}>ZYLD</Text>
      </View>
      <View style={{ flex: 1 }}>{screen}</View>
      <View style={s.tabs}>
        {[['store', 'Store'], ['upload', 'Publish'], ['mine', 'My Apps']].map(([k, label]) => (
          <TouchableOpacity key={k} style={s.tab} onPress={() => { setDetail(null); setTab(k); }}>
            <Text style={{ color: tab === k ? C.gold : C.dim, fontWeight: '700' }}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg, paddingTop: RNStatusBar.currentHeight || 44 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 10 },
  brand: { color: C.cream, fontSize: 22, fontWeight: '900', letterSpacing: 4 },
  page: { padding: 16, paddingBottom: 40 },
  h1: { color: C.cream, fontSize: 24, fontWeight: '800', marginVertical: 8 },
  title: { color: C.cream, fontSize: 16, fontWeight: '700' },
  body: { color: C.cream, lineHeight: 21, marginTop: 14 },
  dim: { color: C.dim, marginTop: 4 },
  back: { color: C.gold, fontSize: 16, marginBottom: 14 },
  input: { backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 12, color: C.cream, padding: 12, marginTop: 10 },
  btn: { backgroundColor: C.gold, borderRadius: 12, padding: 14, alignItems: 'center', marginTop: 12 },
  ghost: { backgroundColor: 'transparent', borderWidth: 1, borderColor: C.line },
  danger: { backgroundColor: 'transparent', borderWidth: 1, borderColor: C.red },
  btnText: { color: '#151208', fontWeight: '800' },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderRadius: 14, padding: 12, marginBottom: 10 },
  avatar: { width: 48, height: 48, borderRadius: 12, backgroundColor: C.line, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: C.gold, fontSize: 22, fontWeight: '900' },
  tag: { color: C.gold, fontSize: 12 },
  choice: { flex: 1, borderWidth: 1, borderColor: C.line, borderRadius: 12, padding: 12, alignItems: 'center', marginTop: 12 },
  tabs: { flexDirection: 'row', borderTopWidth: 1, borderColor: C.line, paddingBottom: 14 },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 14 },
});
