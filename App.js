import 'react-native-url-polyfill/auto';
import {
  PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold, useFonts,
} from '@expo-google-fonts/plus-jakarta-sans';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import * as Clipboard from 'expo-clipboard';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert, BackHandler, FlatList, Image, Keyboard, Linking,
  RefreshControl, ScrollView, Share, StatusBar as RNStatusBar, StyleSheet, Text as RNText, TextInput as RNTextInput,
  TouchableOpacity, View,
} from 'react-native';

const SUPABASE_URL = 'https://garvtqliwpupojbaenxi.supabase.co';
const SUPABASE_KEY = 'sb_publishable_AppWQPoqiVBcb_468gbAsw_Z-LSvFmb';
// Web page used for share links
const WEB_URL = 'https://zyld-store.vercel.app';

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
});

const C = {
  bg: '#FFFFFF', soft: '#F5F6F8', line: '#E8E9EE', ink: '#111318', body: '#3D414B', dim: '#737885',
  gold: '#9A7208', goldSoft: '#FBF3DC', red: '#C9372C',
};
const FONTS = { 400: 'PlusJakartaSans_400Regular', 500: 'PlusJakartaSans_500Medium', 600: 'PlusJakartaSans_600SemiBold', 700: 'PlusJakartaSans_700Bold', 800: 'PlusJakartaSans_800ExtraBold', 900: 'PlusJakartaSans_800ExtraBold' };
const font = (style) => {
  const weight = StyleSheet.flatten(style)?.fontWeight;
  return [style, { fontFamily: FONTS[weight === 'bold' ? 700 : weight] || FONTS[400], fontWeight: 'normal' }];
};
const Text = ({ style, ...p }) => <RNText {...p} style={font(style)} />;
const TextInput = ({ style, ...p }) => <RNTextInput {...p} style={font(style)} />;
const mb = (b) => (b / 1048576).toFixed(1) + ' MB';
const statusOf = (a) => a.visibility === 'private' ? 'Private' : a.hidden ? 'Hidden' : 'Public';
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

// Square crop, shrink to 192px, return a small data URL
async function pickIcon() {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 });
  if (r.canceled) return null;
  const out = await ImageManipulator.manipulateAsync(r.assets[0].uri, [{ resize: { width: 192, height: 192 } }],
    { compress: 0.85, format: ImageManipulator.SaveFormat.WEBP, base64: true });
  return `data:image/webp;base64,${out.base64}`;
}

function AppIcon({ app, size = 56 }) {
  const box = { width: size, height: size, borderRadius: size * 0.26 };
  if (app.icon) return <Image source={{ uri: app.icon }} style={[box, { backgroundColor: C.line }]} />;
  return (
    <LinearGradient colors={['#FDF6E2', '#F3E7C2']} style={[box, s.center]}>
      <Text style={{ color: C.gold, fontSize: size * 0.42, fontWeight: '900' }}>{(app.name || '?')[0].toUpperCase()}</Text>
    </LinearGradient>
  );
}

function Btn({ title, onPress, kind, disabled, icon }) {
  const color = kind === 'ghost' ? C.ink : kind === 'danger' ? C.red : '#FFFFFF';
  const inner = (
    <View style={s.btnRow}>
      {icon && <Ionicons name={icon} size={18} color={color} />}
      <Text style={{ color, fontWeight: '700', fontSize: 15 }}>{title}</Text>
    </View>
  );
  return (
    <TouchableOpacity activeOpacity={0.8} onPress={onPress} disabled={disabled} style={[{ marginTop: 12 }, disabled && { opacity: 0.5 }]}>
      {kind
        ? <View style={[s.btn, s.ghost, kind === 'danger' && { borderColor: '#F2C9C5' }]}>{inner}</View>
        : <View style={[s.btn, { backgroundColor: C.ink }]}>{inner}</View>}
    </TouchableOpacity>
  );
}
const Input = (p) => <TextInput placeholderTextColor={C.dim} {...p} style={[s.input, p.multiline && { height: 100, textAlignVertical: 'top' }]} />;

async function pickApk() {
  const r = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  if (r.canceled) return null;
  const f = r.assets[0];
  if (!f.name.toLowerCase().endsWith('.apk')) throw new Error('Choose a .apk file');
  const info = await FileSystem.getInfoAsync(f.uri);
  return { ...f, size: info.size };
}

async function sendApk(url, file, onProgress) {
  const task = FileSystem.createUploadTask(url, file.uri, {
    httpMethod: 'PUT',
    uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
    headers: { 'Content-Type': 'application/vnd.android.package-archive' },
  }, (p) => onProgress(p.totalBytesSent / p.totalBytesExpectedToSend));
  const res = await task.uploadAsync();
  if (res.status !== 200) throw new Error(`Upload failed (${res.status})`);
}

function Choice({ options, value, onChange }) {
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      {options.map(([v, label]) => (
        <TouchableOpacity key={label} onPress={() => onChange(v)} style={[s.choice, value === v && { borderColor: C.ink, borderWidth: 2 }]}>
          <Text style={{ color: value === v ? C.ink : C.dim, fontWeight: '700' }}>{label}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}
const PRICE = [[false, 'Free'], [true, 'Paid']];
const SEEN = [['public', 'Public'], ['private', 'Private']];

function Progress({ value }) {
  return (
    <View style={{ marginTop: 20 }}>
      <View style={s.track}><View style={[s.fill, { width: `${Math.round(value * 100)}%` }]} /></View>
      <Text style={[s.dim, { textAlign: 'center' }]}>Uploading {Math.round(value * 100)}%. Keep the app open.</Text>
    </View>
  );
}

function Auth() {
  const [signup, setSignup] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  async function go() {
    if (signup && !name.trim()) return oops(new Error('Enter your name'));
    if (!email.trim() || !password) return oops(new Error('Enter your email and password'));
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
    <ScrollView contentContainerStyle={s.authPage} keyboardShouldPersistTaps="handled">
      <View style={[s.logoBox, s.authLogo]}><Image source={require('./logo.png')} style={{ width: 46, height: 46 }} /></View>
      <Text style={[s.h1, { textAlign: 'center' }]}>{signup ? 'Create account' : 'Welcome to ZYLD'}</Text>
      <Text style={[s.dim, { textAlign: 'center', marginBottom: 8 }]}>{signup ? 'Sign up to download our apps' : 'Login to continue'}</Text>
      {signup && <Input placeholder="Your name" value={name} onChangeText={setName} />}
      <Input placeholder="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
      <Input placeholder="Password (6+ characters)" value={password} onChangeText={setPassword} secureTextEntry />
      <Btn title={busy ? 'Please wait…' : signup ? 'Sign up' : 'Login'} onPress={go} disabled={busy} />
      <Btn kind="ghost" title={signup ? 'I already have an account' : 'New here? Create account'} onPress={() => setSignup(!signup)} />
    </ScrollView>
  );
}

function List({ all, open }) {
  const [apps, setApps] = useState([]);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    let query = supabase.from('apps').select('*').eq('status', 'ready').order('created_at', { ascending: false }).limit(100);
    if (!all) query = query.eq('visibility', 'public').eq('hidden', false);
    if (q.trim()) query = query.ilike('name', `%${q.trim()}%`);
    const { data, error } = await query;
    setLoading(false);
    if (error) return oops(error);
    setApps(data);
  }, [all, q]);

  useEffect(() => { const t = setTimeout(load, 300); return () => clearTimeout(t); }, [load]);

  const header = all ? <Text style={s.section}>Your apps ({apps.length})</Text> : !q.trim() ? (
    <View>
      <LinearGradient colors={['#1B1D24', '#111318']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.hero}>
        <Text style={s.heroSmall}>ZYLD STORE</Text>
        <Text style={s.heroTitle}>Official apps{'\n'}from ZYLD.</Text>
        <Text style={s.heroSub}>Built by us. Download here.</Text>
      </LinearGradient>
      {apps.length > 0 && <Text style={s.section}>Our apps</Text>}
    </View>
  ) : null;

  return (
    <View style={{ flex: 1 }}>
      <View style={s.search}>
        <Ionicons name="search" size={18} color={C.dim} />
        <TextInput placeholder="Search apps" placeholderTextColor={C.dim} value={q} onChangeText={setQ} style={s.searchInput} />
        {!!q && <TouchableOpacity onPress={() => setQ('')}><Ionicons name="close-circle" size={18} color={C.dim} /></TouchableOpacity>}
      </View>
      <FlatList
        data={apps}
        keyExtractor={(a) => a.id}
        contentContainerStyle={{ padding: 16, paddingTop: 2, paddingBottom: 48 }}
        ListHeaderComponent={header}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={C.gold} colors={[C.gold]} progressBackgroundColor={C.bg} />}
        ListEmptyComponent={!loading && (
          <View style={{ alignItems: 'center', marginTop: 48 }}>
            <Ionicons name="cube-outline" size={46} color={C.dim} />
            <Text style={s.dim}>No apps yet</Text>
          </View>
        )}
        renderItem={({ item }) => (
          <TouchableOpacity activeOpacity={0.8} style={s.card} onPress={() => open(item)}>
            <AppIcon app={item} />
            <View style={{ flex: 1 }}>
              <Text style={s.title} numberOfLines={1}>{item.name}</Text>
              <Text style={s.dim} numberOfLines={1}>{item.developer}</Text>
              <Text style={s.meta}>{all && item.paid ? 'Paid · ' : ''}{mb(item.size_bytes)} · {item.downloads} download{item.downloads === 1 ? '' : 's'}</Text>
            </View>
            <View style={s.pill}><Text style={s.pillText}>{all ? statusOf(item) : item.paid ? 'Paid' : 'Get'}</Text></View>
          </TouchableOpacity>
        )}
      />
    </View>
  );
}

function Edit({ app, done, back }) {
  const [name, setName] = useState(app.name);
  const [version, setVersion] = useState(app.version);
  const [description, setDescription] = useState(app.description || '');
  const [icon, setIcon] = useState(app.icon);
  const [paid, setPaid] = useState(!!app.paid);
  const [visibility, setVisibility] = useState(app.visibility);
  const [file, setFile] = useState(null);
  const [progress, setProgress] = useState(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    if (!name.trim()) return oops(new Error('Enter the app name'));
    if (!version.trim()) return oops(new Error('Enter the version'));
    setBusy(true);
    try {
      // the new APK goes first, so a failed upload changes nothing
      let size_bytes = app.size_bytes;
      if (file) {
        setProgress(0);
        const { uploadUrl } = await api({ action: 'replace_start', id: app.id, size: file.size });
        await sendApk(uploadUrl, file, setProgress);
        await api({ action: 'replace_finish', id: app.id });
        size_bytes = file.size;
      }
      const changes = { name: name.trim(), version: version.trim(), description: description.trim(), icon, paid, visibility };
      const { error } = await supabase.from('apps').update(changes).eq('id', app.id);
      if (error) throw error;
      Alert.alert('ZYLD', file ? 'New version is live. The share link is the same.' : 'Changes saved.');
      done({ ...app, ...changes, size_bytes });
    } catch (e) {
      setBusy(false);
      setProgress(null);
      oops(e);
    }
  }

  return (
    <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
      <TouchableOpacity disabled={busy} onPress={back} style={s.backBtn}><Ionicons name="arrow-back" size={20} color={C.ink} /></TouchableOpacity>
      <Text style={s.h1}>Edit app</Text>
      <View style={{ alignItems: 'center', marginVertical: 8 }}>
        <TouchableOpacity disabled={busy} onPress={() => pickIcon().then((v) => v && setIcon(v)).catch(oops)}>
          <AppIcon app={{ icon, name }} size={104} />
        </TouchableOpacity>
        <Text style={s.meta}>Tap to change icon</Text>
      </View>
      <Text style={s.label}>App name</Text>
      <Input value={name} onChangeText={setName} maxLength={60} />
      <Text style={s.label}>Version</Text>
      <Input value={version} onChangeText={setVersion} maxLength={20} />
      <Text style={s.label}>Description</Text>
      <Input value={description} onChangeText={setDescription} multiline maxLength={1000} />
      <Text style={s.label}>New version APK (optional)</Text>
      <TouchableOpacity style={s.fileDrop} disabled={busy} onPress={() => pickApk().then((f) => f && setFile(f)).catch(oops)}>
        <Ionicons name={file ? 'checkmark-circle' : 'cloud-upload-outline'} size={28} color={C.gold} />
        <Text style={s.title} numberOfLines={1}>{file ? file.name : 'Choose new APK'}</Text>
        <Text style={s.meta}>{file ? mb(file.size) : 'Leave empty to keep the current file'}</Text>
      </TouchableOpacity>
      <Choice options={PRICE} value={paid} onChange={setPaid} />
      <Choice options={SEEN} value={visibility} onChange={setVisibility} />
      {progress !== null ? <Progress value={progress} /> : <Btn title={busy ? 'Saving…' : 'Save changes'} onPress={save} disabled={busy} />}
    </ScrollView>
  );
}

function Detail({ app, admin, back }) {
  const [a, setA] = useState(app);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  // paid apps: undefined while loading, null when not asked yet
  const [request, setRequest] = useState(undefined);
  const [asking, setAsking] = useState(false);
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const run = async (fn) => { setBusy(true); try { await fn(); } catch (e) { oops(e); } setBusy(false); };
  const locked = a.paid && !admin;

  const loadRequest = useCallback(async () => {
    const { data: auth } = await supabase.auth.getSession();
    const { data, error } = await supabase.from('requests').select('status')
      .eq('app_id', app.id).eq('user_id', auth.session?.user.id).maybeSingle();
    if (error) return oops(error);
    setRequest(data);
  }, [app.id]);
  useEffect(() => { if (locked) loadRequest(); }, [locked, loadRequest]);

  const download = () => run(async () => { const { url } = await api({ action: 'download', id: a.id }); await Linking.openURL(url); });
  const send = () => run(async () => {
    const { error } = await supabase.from('requests').insert({ app_id: a.id, phone: phone.trim(), message: message.trim() });
    if (error && error.code !== '23505') throw error;
    setAsking(false);
    await loadRequest();
    Alert.alert('ZYLD', 'Request sent. The admin will contact you.');
  });
  const remove = () => Alert.alert('Delete app?', a.name, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: () => run(async () => { await api({ action: 'delete', id: a.id }); back(); }) },
  ]);

  if (editing) return <Edit app={a} back={() => setEditing(false)} done={(next) => { setA(next); setEditing(false); }} />;

  const canDownload = !locked || request?.status === 'approved';
  return (
    <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
      <TouchableOpacity onPress={back} style={s.backBtn}><Ionicons name="arrow-back" size={20} color={C.ink} /></TouchableOpacity>
      <View style={{ alignItems: 'center' }}>
        <AppIcon app={a} size={104} />
        <Text style={[s.h1, { textAlign: 'center', marginTop: 14 }]}>{a.name}</Text>
        <Text style={{ color: C.gold, fontWeight: '600' }}>{a.developer} · {a.paid ? 'Paid' : 'Free'}</Text>
      </View>
      <View style={s.stats}>
        {[[a.downloads, 'Downloads'], [mb(a.size_bytes), 'Size'], [a.version, 'Version']].map(([v, label]) => (
          <View key={label} style={{ flex: 1, alignItems: 'center' }}>
            <Text style={s.title} numberOfLines={1}>{v}</Text>
            <Text style={s.meta}>{label}</Text>
          </View>
        ))}
      </View>
      {!!a.description && <View><Text style={s.section}>About this app</Text><Text style={s.body}>{a.description}</Text></View>}
      {canDownload && <Btn icon="download-outline" title={busy ? 'Please wait…' : 'Download APK'} onPress={download} disabled={busy} />}
      {!canDownload && request === null && !asking && <Btn icon="chatbubble-ellipses-outline" title="Contact Admin" onPress={() => setAsking(true)} />}
      {!canDownload && request === null && asking && <View>
        <Input placeholder="Your phone number (optional)" value={phone} onChangeText={setPhone} keyboardType="phone-pad" maxLength={20} />
        <Input placeholder="Message (optional)" value={message} onChangeText={setMessage} multiline maxLength={300} />
        <Btn icon="send-outline" title={busy ? 'Sending…' : 'Send request'} onPress={send} disabled={busy} />
      </View>}
      {!canDownload && request?.status === 'new' && <>
        <View style={s.notice}><Text style={s.noticeText}>Request sent. The admin will contact you.</Text></View>
        <Btn kind="ghost" title="Check again" onPress={loadRequest} />
      </>}
      {a.visibility === 'public' && <>
        <Btn kind="ghost" icon="share-social-outline" title="Share link" onPress={() => Share.share({ message: `${a.name} - ${linkOf(a.id)}` })} />
        <Btn kind="ghost" icon="link-outline" title="Copy link" onPress={async () => { await Clipboard.setStringAsync(linkOf(a.id)); Alert.alert('ZYLD', 'Link copied'); }} />
      </>}
      {admin && <>
        {a.visibility === 'private' && <Text style={s.dim}>Private: only you can see this.</Text>}
        <Btn kind="ghost" icon="create-outline" title="Edit app / new version" onPress={() => setEditing(true)} />
        <Btn kind="danger" title="Delete" onPress={remove} disabled={busy} />
      </>}
      <Text style={[s.dim, { marginTop: 16, fontSize: 12 }]}>Download ZYLD apps only from this official store.</Text>
    </ScrollView>
  );
}

function Requests({ changed }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase.from('requests').select('*, apps(name)').order('created_at', { ascending: false }).limit(200);
    setLoading(false);
    if (error) return oops(error);
    setItems(data);
    changed(data.filter((r) => r.status === 'new').length);
  }, [changed]);
  useEffect(() => { load(); }, [load]);

  const act = async (query) => {
    const { error } = await query;
    if (error) return oops(error);
    load();
  };
  const open = (url) => Linking.openURL(url).catch(oops);

  return (
    <FlatList
      data={items}
      keyExtractor={(r) => r.id}
      contentContainerStyle={{ padding: 16, paddingBottom: 48 }}
      ListHeaderComponent={<Text style={[s.section, { marginTop: 0 }]}>Requests ({items.length})</Text>}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} colors={[C.gold]} />}
      ListEmptyComponent={!loading && <Text style={s.dim}>No requests yet</Text>}
      renderItem={({ item }) => (
        <View style={s.request}>
          <Text style={s.title}>{item.name} wants {item.apps?.name}</Text>
          <Text style={s.dim} selectable>{item.email}</Text>
          {!!item.phone && <Text style={s.dim} selectable>{item.phone}</Text>}
          {!!item.message && <Text style={[s.body, { marginTop: 6 }]}>{item.message}</Text>}
          <Text style={s.meta}>{item.status === 'approved' ? 'Download allowed' : 'New'}</Text>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}><Btn kind="ghost" icon="mail-outline" title="Email" onPress={() => open(`mailto:${item.email}`)} /></View>
            {!!item.phone && <View style={{ flex: 1 }}><Btn kind="ghost" icon="call-outline" title="Call" onPress={() => open(`tel:${item.phone.replace(/[^0-9+]/g, '')}`)} /></View>}
          </View>
          {item.status === 'new' && <Btn icon="checkmark-circle-outline" title="Allow download (paid)" onPress={() => Alert.alert('Allow download?', `${item.email} can download ${item.apps?.name}. Do this only after payment.`, [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Allow', onPress: () => act(supabase.from('requests').update({ status: 'approved' }).eq('id', item.id)) },
          ])} />}
          <Btn kind="danger" title={item.status === 'approved' ? 'Remove access' : 'Remove request'} onPress={() => act(supabase.from('requests').delete().eq('id', item.id))} />
        </View>
      )}
    />
  );
}

function Upload({ done }) {
  const [file, setFile] = useState(null);
  const [icon, setIcon] = useState(null);
  const [name, setName] = useState('');
  const [version, setVersion] = useState('1.0');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState('public');
  const [paid, setPaid] = useState(false);
  const [progress, setProgress] = useState(null);

  async function pick() {
    try {
      const f = await pickApk();
      if (!f) return;
      setFile(f);
      if (!name) setName(f.name.replace(/\.apk$/i, ''));
    } catch (e) { oops(e); }
  }

  async function upload() {
    if (!file) return oops(new Error('Choose an APK first'));
    if (!name.trim()) return oops(new Error('Enter the app name'));
    if (!icon) return oops(new Error('Add an app icon'));
    setProgress(0);
    let id;
    try {
      const start = await api({ action: 'start', name, version, description, visibility, paid, size: file.size });
      id = start.id;
      const saved = await supabase.from('apps').update({ icon }).eq('id', id);
      if (saved.error) throw saved.error;
      await sendApk(start.uploadUrl, file, setProgress);
      await api({ action: 'finish', id });
      Alert.alert('ZYLD', visibility === 'public' ? 'Published. It is now in the store.' : 'Saved as private.');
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
      <View style={{ alignItems: 'center', marginVertical: 8 }}>
        <TouchableOpacity disabled={busy} onPress={() => pickIcon().then((v) => v && setIcon(v)).catch(oops)}>
          {icon
            ? <AppIcon app={{ icon }} size={104} />
            : <View style={s.iconDrop}><Ionicons name="image-outline" size={30} color={C.gold} /><Text style={s.meta}>Add icon</Text></View>}
        </TouchableOpacity>
      </View>
      <TouchableOpacity style={s.fileDrop} onPress={pick} disabled={busy}>
        <Ionicons name={file ? 'checkmark-circle' : 'cloud-upload-outline'} size={28} color={C.gold} />
        <Text style={s.title} numberOfLines={1}>{file ? file.name : 'Choose APK file'}</Text>
        <Text style={s.meta}>{file ? mb(file.size) : 'Max 200 MB'}</Text>
      </TouchableOpacity>
      <Input placeholder="App name" value={name} onChangeText={setName} maxLength={60} />
      <Input placeholder="Version" value={version} onChangeText={setVersion} maxLength={20} />
      <Input placeholder="Description" value={description} onChangeText={setDescription} multiline maxLength={1000} />
      <Choice options={PRICE} value={paid} onChange={setPaid} />
      <Text style={s.dim}>{paid ? 'Users contact you; you allow the download.' : 'Anyone can download it free.'}</Text>
      <Choice options={SEEN} value={visibility} onChange={setVisibility} />
      <Text style={s.dim}>{visibility === 'public' ? 'Everyone can see it.' : 'Only you can see it.'}</Text>
      {busy ? <Progress value={progress} /> : <Btn icon="rocket-outline" title="Publish" onPress={upload} />}
    </ScrollView>
  );
}

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold,
  });
  const [tab, setTab] = useState('store');
  // undefined while loading, null when logged out
  const [user, setUser] = useState(undefined);
  const [admin, setAdmin] = useState(false);
  const [keyboard, setKeyboard] = useState(0);
  const [detail, setDetail] = useState(null);
  const [waiting, setWaiting] = useState(0);
  const told = useRef(0);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setUser(data.session?.user ?? null));
    const { data } = supabase.auth.onAuthStateChange((_e, session) => {
      setUser((old) => (old && old.id === session?.user?.id ? old : session?.user ?? null));
    });
    return () => data.subscription.unsubscribe();
  }, []);

  // the server decides who is admin; everyone else gets the user page
  useEffect(() => {
    setAdmin(false);
    setTab('store');
    setDetail(null);
    if (!user) return;
    let alive = true;
    supabase.from('admins').select('user_id').eq('user_id', user.id).maybeSingle()
      .then(({ data }) => { if (alive) setAdmin(!!data); });
    return () => { alive = false; };
  }, [user]);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', (e) => setKeyboard(e.endCoordinates.height));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboard(0));
    return () => { show.remove(); hide.remove(); };
  }, []);

  // admin: look for new requests on open, on screen changes and every 30 seconds
  useEffect(() => {
    if (!admin) { setWaiting(0); told.current = 0; return; }
    const check = async () => {
      const { count, error } = await supabase.from('requests').select('id', { count: 'exact', head: true }).eq('status', 'new');
      if (error) return;
      if (count > told.current) Alert.alert('New request', `${count} user(s) asking for a paid app`, [
        { text: 'Later' }, { text: 'View', onPress: () => { setDetail(null); setTab('requests'); } },
      ]);
      told.current = count;
      setWaiting(count);
    };
    check();
    const timer = setInterval(check, 30000);
    return () => clearInterval(timer);
  }, [admin, tab, detail]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (detail) { setDetail(null); return true; }
      if (tab !== 'store') { setTab('store'); return true; }
      return false;
    });
    return () => sub.remove();
  }, [detail, tab]);

  if ((!fontsLoaded && !fontError) || user === undefined) return <View style={s.root} />;

  let screen;
  if (!user) screen = <Auth />;
  else if (detail) screen = <Detail key={detail.id} app={detail} admin={admin} back={() => setDetail(null)} />;
  else if (admin && tab === 'upload') screen = <Upload done={() => setTab('manage')} />;
  else if (admin && tab === 'manage') screen = <List key="manage" all open={setDetail} />;
  else if (admin && tab === 'requests') screen = <Requests changed={setWaiting} />;
  else screen = <List key="store" open={setDetail} />;

  return (
    <View style={[s.root, { paddingBottom: keyboard }]}>
      <StatusBar style="dark" />
      <View style={s.header}>
        <View style={s.logoBox}><Image source={require('./logo.png')} style={{ width: 24, height: 24 }} /></View>
        <Text style={s.brand}>ZYLD</Text>
        {!!user && (
          <TouchableOpacity style={{ marginLeft: 'auto', padding: 8 }} onPress={() => Alert.alert('Logout?', user.email, [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Logout', style: 'destructive', onPress: () => supabase.auth.signOut() },
          ])}>
            <Ionicons name="log-out-outline" size={22} color={C.dim} />
          </TouchableOpacity>
        )}
      </View>
      <View style={{ flex: 1 }}>{screen}</View>
      {admin && !keyboard && <View style={s.tabs}>
        {[['store', 'Store', 'storefront'], ['upload', 'Publish', 'add-circle'], ['manage', 'Manage', 'grid'], ['requests', waiting ? `Requests (${waiting})` : 'Requests', 'chatbubbles']].map(([k, label, icon]) => (
          <TouchableOpacity key={k} style={s.tab} onPress={() => { setDetail(null); setTab(k); }}>
            <View style={[s.tabIcon, tab === k && { backgroundColor: C.goldSoft }]}>
              <Ionicons name={tab === k ? icon : `${icon}-outline`} size={22} color={tab === k ? C.gold : C.dim} />
            </View>
            <Text style={{ color: tab === k ? C.ink : C.dim, fontSize: 11, fontWeight: '700' }}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>}
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg, paddingTop: RNStatusBar.currentHeight || 44 },
  center: { alignItems: 'center', justifyContent: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, paddingVertical: 12 },
  logoBox: { width: 38, height: 38, borderRadius: 11, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  brand: { color: C.ink, fontSize: 20, fontWeight: '800', letterSpacing: 3 },
  page: { padding: 20, paddingBottom: 48 },
  authPage: { flexGrow: 1, justifyContent: 'center', padding: 24, paddingBottom: 60 },
  authLogo: { width: 76, height: 76, borderRadius: 22, alignSelf: 'center', marginBottom: 14 },
  h1: { color: C.ink, fontSize: 25, fontWeight: '800', marginVertical: 6 },
  section: { color: C.ink, fontSize: 18, fontWeight: '800', marginTop: 24, marginBottom: 6 },
  title: { color: C.ink, fontSize: 15, fontWeight: '700' },
  body: { color: C.body, lineHeight: 23 },
  dim: { color: C.dim, marginTop: 2, fontSize: 13 },
  meta: { color: C.dim, fontSize: 12, marginTop: 3, fontWeight: '500' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 16, marginBottom: 12, paddingHorizontal: 16, borderRadius: 14, backgroundColor: C.soft },
  searchInput: { flex: 1, color: C.ink, paddingVertical: 12 },
  hero: { borderRadius: 20, padding: 22, marginTop: 10 },
  heroSmall: { color: '#E4C25B', fontSize: 11, fontWeight: '700', letterSpacing: 2 },
  heroTitle: { color: '#FFFFFF', fontSize: 26, fontWeight: '800', lineHeight: 34, marginTop: 8 },
  heroSub: { color: '#B7BAC4', fontSize: 13, marginTop: 8 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 13, borderBottomWidth: 1, borderColor: C.line },
  pill: { backgroundColor: C.soft, borderRadius: 20, paddingHorizontal: 18, paddingVertical: 7 },
  pillText: { color: C.ink, fontSize: 12, fontWeight: '800' },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  stats: { flexDirection: 'row', borderTopWidth: 1, borderBottomWidth: 1, borderColor: C.line, paddingVertical: 14, marginTop: 20, marginBottom: 4 },
  input: { backgroundColor: C.soft, borderRadius: 14, color: C.ink, padding: 14, marginTop: 12 },
  btn: { borderRadius: 14, padding: 15, alignItems: 'center' },
  btnRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  ghost: { backgroundColor: C.bg, borderWidth: 1, borderColor: C.line },
  iconDrop: { width: 104, height: 104, borderRadius: 27, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#C9CCD4', alignItems: 'center', justifyContent: 'center', backgroundColor: C.soft },
  fileDrop: { alignItems: 'center', gap: 4, padding: 20, marginTop: 8, borderRadius: 18, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#C9CCD4', backgroundColor: C.soft },
  choice: { flex: 1, borderWidth: 1, borderColor: C.line, borderRadius: 14, padding: 13, alignItems: 'center', marginTop: 12 },
  track: { height: 8, borderRadius: 4, backgroundColor: C.line, overflow: 'hidden', marginBottom: 8 },
  fill: { height: 8, backgroundColor: C.ink },
  label: { color: C.dim, fontSize: 12, fontWeight: '700', marginTop: 14, marginBottom: -6 },
  request: { borderWidth: 1, borderColor: C.line, borderRadius: 18, padding: 14, marginTop: 12 },
  notice: { backgroundColor: C.goldSoft, borderRadius: 14, padding: 14, marginTop: 16 },
  noticeText: { color: C.gold, fontWeight: '700', textAlign: 'center' },
  tabs: { flexDirection: 'row', backgroundColor: C.bg, borderTopWidth: 1, borderColor: C.line, paddingTop: 8, paddingBottom: 18 },
  tab: { flex: 1, alignItems: 'center', gap: 2 },
  tabIcon: { paddingHorizontal: 18, paddingVertical: 4, borderRadius: 16 },
});
