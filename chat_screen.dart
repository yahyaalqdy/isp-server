// chat_screen.dart — نظام المحادثات والاتصال المتكامل (واجهة متقدمة بنمط واتساب عمر)

import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';

import '../auth.dart'; // ✅ تم إضافته للوصول إلى بيانات المستخدم الحالي
import '../db.dart';
import '../settings.dart';
import '../theme.dart';

typedef RowMap = Map<String, Object?>;

class _ChatThemePreset {
  final String id;
  final String name;
  final Color primary;
  final Color accent;
  final Color myBubbleStart;
  final Color myBubbleEnd;
  final Color peerBubble;
  final Color bgDark;
  final Color wallpaperTint;

  const _ChatThemePreset({
    required this.id,
    required this.name,
    required this.primary,
    required this.accent,
    required this.myBubbleStart,
    required this.myBubbleEnd,
    required this.peerBubble,
    required this.bgDark,
    required this.wallpaperTint,
  });
}

class ChatScreen extends StatefulWidget {
  const ChatScreen({super.key});
  @override
  State<ChatScreen> createState() => _ChatScreenState();
}

class _ChatScreenState extends State<ChatScreen> {
  static const List<_ChatThemePreset> _presets = [
    _ChatThemePreset(
      id: 'omar_emerald',
      name: 'عمر الزمردي',
      primary: Color(0xFF008069),
      accent: Color(0xFF25D366),
      myBubbleStart: Color(0xFF005C4B),
      myBubbleEnd: Color(0xFF075E54),
      peerBubble: Color(0xFF1F2C34),
      bgDark: Color(0xFF0B141A),
      wallpaperTint: Color(0xFF111B21),
    ),
    _ChatThemePreset(
      id: 'omar_royal',
      name: 'عمر الملكي',
      primary: Color(0xFF6D28D9),
      accent: Color(0xFFC084FC),
      myBubbleStart: Color(0xFF5B21B6),
      myBubbleEnd: Color(0xFF4C1D95),
      peerBubble: Color(0xFF1E1B4B),
      bgDark: Color(0xFF090814),
      wallpaperTint: Color(0xFF131126),
    ),
    _ChatThemePreset(
      id: 'omar_ocean',
      name: 'عمر المحيطي',
      primary: Color(0xFF0284C7),
      accent: Color(0xFF38BDF8),
      myBubbleStart: Color(0xFF0369A1),
      myBubbleEnd: Color(0xFF1D4ED8),
      peerBubble: Color(0xFF1E293B),
      bgDark: Color(0xFF07111E),
      wallpaperTint: Color(0xFF0D1B2A),
    ),
    _ChatThemePreset(
      id: 'omar_crimson',
      name: 'عمر العنابي',
      primary: Color(0xFF9F1239),
      accent: Color(0xFFFB7185),
      myBubbleStart: Color(0xFF881337),
      myBubbleEnd: Color(0xFF7A1515),
      peerBubble: Color(0xFF26171D),
      bgDark: Color(0xFF12080C),
      wallpaperTint: Color(0xFF1D0D14),
    ),
    _ChatThemePreset(
      id: 'omar_gold',
      name: 'عمر الذهبي',
      primary: Color(0xFFB45309),
      accent: Color(0xFFFBBF24),
      myBubbleStart: Color(0xFF92400E),
      myBubbleEnd: Color(0xFF78350F),
      peerBubble: Color(0xFF241E14),
      bgDark: Color(0xFF110E08),
      wallpaperTint: Color(0xFF1C170E),
    ),
    _ChatThemePreset(
      id: 'omar_teal',
      name: 'عمر الفيروزي',
      primary: Color(0xFF0F766E),
      accent: Color(0xFF2DD4BF),
      myBubbleStart: Color(0xFF115E59),
      myBubbleEnd: Color(0xFF134E4A),
      peerBubble: Color(0xFF172A2A),
      bgDark: Color(0xFF071414),
      wallpaperTint: Color(0xFF0E2121),
    ),
  ];

  static const List<String> _emojis = [
    '😀', '😂', '😍', '🤩', '😎', '🥳', '🙏', '👍', '❤️', '🔥',
    '⚡', '✅', '🚀', '💬', '📶', '📡', '💳', '🎁', '🌟', '👏',
    '🤝', '😊', '😜', '🤔', '😅', '🙌', '💯', '🎉', '📞', '🔒',
  ];

  static const List<Map<String, String>> _stickers = [
    {'emoji': '⚡', 'label': 'نت سريع'},
    {'emoji': '📶', 'label': 'إشارة ممتازة'},
    {'emoji': '💳', 'label': 'تم السداد'},
    {'emoji': '🎁', 'label': 'باقة إضافية'},
    {'emoji': '🛠️', 'label': 'جاري الصيانة'},
    {'emoji': '🙏', 'label': 'شكراً لتواصلك'},
    {'emoji': '🚀', 'label': 'تم التفعيل'},
    {'emoji': '📞', 'label': 'اتصل بنا'},
  ];

  final _msgCtrl = TextEditingController();
  final _msgScroll = ScrollController();
  final _random = Random();

  List<RowMap> _contacts = [];
  List<RowMap> _messages = [];
  final Map<String, int> _unreadMap = {};
  final Map<String, bool> _onlineMap = {};

  bool _loading = true;
  String _q = '';
  String _roleFilter = 'all'; // all | staff | sub
  String _serverUrl = '';
  String _selectedThemeId = 'omar_emerald';
  bool _showWallpaperPattern = true;
  bool _showEmojiPanel = false;
  int _panelTab = 0; // 0 = emoji, 1 = stickers

  RowMap? _activeContact;
  bool _peerTyping = false;
  bool _isRecording = false;
  int _recordSeconds = 0;
  Timer? _recordTimer;
  Timer? _pollTimer;

  bool _inCall = false;
  bool _isMuted = false;
  bool _isSpeakerOn = true;
  int _callSeconds = 0;
  String _callStatus = 'جاري الاتصال الصوتي المباشر...';
  Timer? _callTimer;

  _ChatThemePreset get _chatTheme => _presets.firstWhere(
        (p) => p.id == _selectedThemeId,
        orElse: () => _presets.first,
      );

  @override
  void initState() {
    super.initState();
    _initDbAndLoad();
    _pollTimer = Timer.periodic(const Duration(seconds: 4), (_) => _pollUpdates());
  }

  @override
  void dispose() {
    _pollTimer?.cancel();
    _recordTimer?.cancel();
    _callTimer?.cancel();
    _msgCtrl.dispose();
    _msgScroll.dispose();
    super.dispose();
  }

  Future<void> _initDbAndLoad() async {
    await Settings.loadAll();
    _serverUrl = Settings.get('server_url', Settings.get('api_url', '')).trim();
    final savedTheme = Settings.get('chat_theme_id', 'omar_emerald').trim();
    if (_presets.any((p) => p.id == savedTheme)) {
      _selectedThemeId = savedTheme;
    }
    _showWallpaperPattern = Settings.getBool('chat_wallpaper_pattern', def: true);

    final db = Db.instance.db;
    await db.execute('''
      CREATE TABLE IF NOT EXISTS local_chat_messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        peer_key TEXT NOT NULL,
        sender_is_me INTEGER DEFAULT 1,
        message_type TEXT DEFAULT 'text',
        message TEXT DEFAULT '',
        file_path TEXT DEFAULT '',
        is_read INTEGER DEFAULT 0,
        created_at TEXT DEFAULT ''
      )
    ''');

    await _loadContacts();
  }

  Future<void> _saveChatTheme(String themeId) async {
    setState(() => _selectedThemeId = themeId);
    await Settings.set('chat_theme_id', themeId);
  }

  Future<void> _toggleWallpaperPattern(bool val) async {
    setState(() => _showWallpaperPattern = val);
    await Settings.set('chat_wallpaper_pattern', val ? '1' : '0');
  }

  String _contactKey(RowMap c) {
    final id = (c['id'] ?? '').toString();
    final kind = (c['kind'] ?? 'sub').toString();
    return '$kind:$id';
  }

  Future<void> _loadContacts() async {
    final db = Db.instance.db;
    final list = <RowMap>[];
    final seenKeys = <String>{};

    void addContact(RowMap item) {
      final k = _contactKey(item);
      if (seenKeys.contains(k)) return;
      seenKeys.add(k);
      list.add(item);
    }

    // 1) جلب جميع المستخدمين / الموظفين من جدول users وجدول admins
    for (final table in ['users', 'admins']) {
      try {
        final rows = await db.query(table, orderBy: 'id ASC');
        for (final u in rows) {
          final name = (u['full_name'] ?? u['name'] ?? u['username'] ?? '').toString().trim();
          if (name.isEmpty) continue;
          final role = (u['role'] ?? '').toString().trim();
          addContact({
            'id': u['id'],
            'kind': 'staff',
            'name': name,
            'phone': (u['phone'] ?? u['phone_number'] ?? '').toString(),
            'avatar': (u['avatar'] ?? u['photo'] ?? '').toString(),
            'subtitle': role.isNotEmpty ? 'مستخدم ($role)' : 'مستخدم / إدارة',
            'is_online': ((u['is_online'] ?? u['online'] ?? 0) as num?)?.toInt() == 1,
          });
        }
      } catch (_) {}
    }

    // 2) جلب المشتركين
    try {
      final subs = await db.query('subscribers', orderBy: 'id DESC');
      for (final s in subs) {
        final name = (s['full_name'] ?? s['name'] ?? '').toString().trim();
        if (name.isEmpty) continue;
        final phone = (s['phone_number'] ?? s['phone'] ?? '').toString();
        addContact({
          'id': s['id'],
          'kind': 'sub',
          'name': name,
          'phone': phone,
          'avatar': (s['avatar'] ?? s['photo'] ?? '').toString(),
          'subtitle': phone.isNotEmpty ? 'مشترك • $phone' : 'مشترك',
          'is_online': ((s['is_online'] ?? s['online'] ?? 0) as num?)?.toInt() == 1,
        });
      }
    } catch (_) {}

    for (var i = 0; i < list.length; i++) {
      final k = _contactKey(list[i]);
      final explicitOnline = list[i]['is_online'] == true;
      _onlineMap[k] = explicitOnline || (list[i]['kind'] == 'staff' && i == 0);
      try {
        final unreadRows = await db.rawQuery(
          'SELECT COUNT(*) AS c FROM local_chat_messages WHERE peer_key = ? AND sender_is_me = 0 AND is_read = 0',
          [k],
        );
        _unreadMap[k] = (unreadRows.first['c'] as num?)?.toInt() ?? 0;
      } catch (_) {
        _unreadMap[k] = 0;
      }
    }

    if (!mounted) return;
    setState(() {
      _contacts = list;
      _loading = false;
    });
  }

  Future<void> _pollUpdates() async {
    if (_activeContact == null) return;
    await _syncRemoteMessagesIfConfigured(_activeContact!);
  }

  Future<void> _openChat(RowMap contact) async {
    final key = _contactKey(contact);
    setState(() {
      _activeContact = contact;
      _unreadMap[key] = 0;
      _peerTyping = false;
      _showEmojiPanel = false;
    });

    try {
      await Db.instance.db.update(
        'local_chat_messages',
        {'is_read': 1},
        where: 'peer_key = ? AND sender_is_me = 0',
        whereArgs: [key],
      );
    } catch (_) {}

    await _loadMessagesFor(contact, scrollBottom: true);
    await _syncRemoteMessagesIfConfigured(contact);
  }

  Future<void> _loadMessagesFor(RowMap contact, {bool scrollBottom = true}) async {
    final key = _contactKey(contact);
    final rows = await Db.instance.db.query(
      'local_chat_messages',
      where: 'peer_key = ?',
      whereArgs: [key],
      orderBy: 'id ASC',
    );
    if (!mounted) return;
    
    // تحديث القائمة فقط إذا كان هناك تغيير
    if (rows.length != _messages.length) {
       setState(() => _messages = rows);
    }

    if (scrollBottom) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (_msgScroll.hasClients) {
          _msgScroll.jumpTo(_msgScroll.position.maxScrollExtent);
        }
      });
    }
  }

  // ✅ تعديل: جلب الرسائل من سيرفر Node.js
  Future<void> _syncRemoteMessagesIfConfigured(RowMap contact) async {
    if (_serverUrl.isEmpty) return;
    final peerKey = _contactKey(contact);
    if (peerKey.isEmpty) return;

    final myId = Auth.currentUser?['id'] ?? 1;
    final myKey = 'staff:$myId';

    final base = _serverUrl.endsWith('/') ? _serverUrl.substring(0, _serverUrl.length - 1) : _serverUrl;
    final uri = Uri.tryParse('$base/api/chat/messages?peer_key=$peerKey&me_key=$myKey');
    if (uri == null) return;

    final client = HttpClient()..connectionTimeout = const Duration(seconds: 6);
    try {
      final req = await client.getUrl(uri);
      final res = await req.close();
      final body = await res.transform(utf8.decoder).join();
      final decoded = jsonDecode(body);
      
      if (decoded is Map && decoded['ok'] == true && decoded['messages'] is List) {
        final messages = decoded['messages'] as List;
        final db = Db.instance.db;
        bool hasNew = false;
        
        for (final m in messages) {
          if (m is! Map) continue;
          final txt = (m['message'] ?? '').toString();
          final createdAt = (m['created_at'] ?? DateTime.now().toIso8601String()).toString();
          final mType = (m['message_type'] ?? 'text').toString();
          final fPath = (m['file_path'] ?? '').toString();
          final isMe = m['sender_key']?.toString() == myKey;
          
          // التحقق من وجود الرسالة مسبقاً لتجنب التكرار
          final exists = await db.query(
            'local_chat_messages',
            where: 'peer_key = ? AND message = ? AND created_at = ?',
            whereArgs: [peerKey, txt, createdAt],
            limit: 1,
          );
          if (exists.isEmpty) {
            await db.insert('local_chat_messages', {
              'peer_key': peerKey,
              'sender_is_me': isMe ? 1 : 0,
              'message_type': mType,
              'message': txt,
              'file_path': fPath,
              'is_read': isMe ? 1 : 0, // إذا كانت قادمة من الطرف الآخر تصبح غير مقروءة
              'created_at': createdAt,
            });
            hasNew = true;
          }
        }
        if (hasNew) {
          await _loadMessagesFor(contact, scrollBottom: true);
        }
      }
    } catch (_) {
    } finally {
      client.close();
    }
  }

  // ✅ تعديل: إرسال الرسائل إلى سيرفر Node.js
  Future<void> _postToBackend(Map<String, String> fields) async {
    if (_serverUrl.isEmpty) return;
    final base = _serverUrl.endsWith('/') ? _serverUrl.substring(0, _serverUrl.length - 1) : _serverUrl;
    final uri = Uri.tryParse('$base/api/chat/send');
    if (uri == null) return;

    final client = HttpClient()..connectionTimeout = const Duration(seconds: 6);
    try {
      final req = await client.postUrl(uri);
      req.headers.contentType = ContentType('application', 'json', charset: 'utf-8');
      
      final myId = Auth.currentUser?['id'] ?? 1;
      final senderKey = 'staff:$myId'; 
      final senderName = Auth.currentUser?['full_name'] ?? 'مستخدم';

      final body = jsonEncode({
        'sender_key': senderKey,
        'receiver_key': fields['receiver_key'],
        'sender_name': senderName,
        'message_type': fields['message_type'] ?? 'text',
        'message': fields['message'] ?? '',
        'file_path': fields['file_path'] ?? '',
      });
      
      req.write(body);
      final res = await req.close();
      await res.drain();
    } catch (_) {
    } finally {
      client.close();
    }
  }

  Future<void> _sendMessage({String? overrideText, String type = 'text', String filePath = ''}) async {
    final contact = _activeContact;
    if (contact == null) return;
    final text = (overrideText ?? _msgCtrl.text).trim();
    if (text.isEmpty && filePath.isEmpty) return;

    if (overrideText == null && type == 'text') _msgCtrl.clear();
    final now = DateTime.now().toIso8601String();
    final key = _contactKey(contact);

    await Db.instance.db.insert('local_chat_messages', {
      'peer_key': key,
      'sender_is_me': 1,
      'message_type': type,
      'message': text.isNotEmpty ? text : filePath.split(Platform.pathSeparator).last,
      'file_path': filePath,
      'is_read': 0,
      'created_at': now,
    });

    await _loadMessagesFor(contact, scrollBottom: true);

    // ✅ إرسال للـ Backend بالمسار الجديد
    unawaited(_postToBackend({
      'receiver_key': key,
      'message_type': type,
      'file_path': filePath,
      'message': text,
    }));
  }

  void _openAttachmentsSheet() {
    if (_activeContact == null) return;
    final pathCtrl = TextEditingController();
    final captionCtrl = TextEditingController();

    showModalBottomSheet<void>(
      context: context,
      backgroundColor: const Color(0xFF0F172A),
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(22)),
      ),
      builder: (ctx) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Text('إرسال مرفقات وبطاقات سريعة',
                  style: TextStyle(fontSize: 14.5, fontWeight: FontWeight.bold, color: Colors.white)),
              const SizedBox(height: 14),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                children: [
                  _attachActionTile(
                    icon: Icons.image_rounded,
                    color: const Color(0xFF8B5CF6),
                    label: 'صورة / ملف',
                    onTap: () {
                      Navigator.pop(ctx);
                      showDialog<void>(
                        context: context,
                        builder: (dCtx) => AlertDialog(
                          backgroundColor: C.card,
                          title: const Text('إرفاق صورة أو ملف', style: TextStyle(fontSize: 14)),
                          content: Column(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              TextField(
                                controller: pathCtrl,
                                textDirection: TextDirection.ltr,
                                decoration: const InputDecoration(
                                  hintText: 'مسار الملف أو اسم المرفق (مثال: invoice.pdf)',
                                ),
                              ),
                              const SizedBox(height: 10),
                              TextField(
                                controller: captionCtrl,
                                decoration: const InputDecoration(hintText: 'تعليق اختياري...'),
                              ),
                            ],
                          ),
                          actions: [
                            TextButton(
                                onPressed: () {
                                  Navigator.pop(dCtx);
                                  pathCtrl.dispose();
                                  captionCtrl.dispose();
                                },
                                child: const Text('إلغاء')),
                            ElevatedButton(
                              onPressed: () {
                                final p = pathCtrl.text.trim();
                                final cap = captionCtrl.text.trim();
                                Navigator.pop(dCtx);
                                if (p.isEmpty && cap.isEmpty) {
                                  pathCtrl.dispose();
                                  captionCtrl.dispose();
                                  return;
                                }
                                final isImg = p.toLowerCase().endsWith('.png') ||
                                    p.toLowerCase().endsWith('.jpg') ||
                                    p.toLowerCase().endsWith('.jpeg') ||
                                    p.toLowerCase().endsWith('.webp');
                                _sendMessage(
                                  overrideText: cap.isNotEmpty
                                      ? '$cap (${p.isNotEmpty ? p.split(Platform.pathSeparator).last : 'مرفق'})'
                                      : 'مرفق: ${p.split(Platform.pathSeparator).last}',
                                  type: isImg ? 'image' : 'file',
                                  filePath: p,
                                );
                                pathCtrl.dispose();
                                captionCtrl.dispose();
                              },
                              child: const Text('إرسال'),
                            ),
                          ],
                        ),
                      );
                    },
                  ),
                  _attachActionTile(
                    icon: Icons.location_on_rounded,
                    color: const Color(0xFF10B981),
                    label: 'الموقع',
                    onTap: () {
                      Navigator.pop(ctx);
                      _sendMessage(
                        overrideText: '📍 موقع العميل / نقطة التغطية: تم إرسال الإحداثيات',
                        type: 'location',
                      );
                    },
                  ),
                  _attachActionTile(
                    icon: Icons.receipt_long_rounded,
                    color: const Color(0xFFF59E0B),
                    label: 'إشعار اشتراك',
                    onTap: () {
                      Navigator.pop(ctx);
                      _sendMessage(
                        overrideText: '🧾 إشعار اشتراك / فاتورة: يرجى مراجعة حالة الباقة والتجديد.',
                        type: 'file',
                      );
                    },
                  ),
                  _attachActionTile(
                    icon: Icons.support_agent_rounded,
                    color: const Color(0xFF06B6D4),
                    label: 'بلاغ فني',
                    onTap: () {
                      Navigator.pop(ctx);
                      _sendMessage(
                        overrideText: '🛠️ بلاغ دعم فني: تم تسجيل الطلب وجاري متابعة الخط.',
                        type: 'file',
                      );
                    },
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _attachActionTile({
    required IconData icon,
    required Color color,
    required String label,
    required VoidCallback onTap,
  }) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(14),
      child: Column(
        children: [
          CircleAvatar(
            radius: 24,
            backgroundColor: color.withValues(alpha: 0.2),
            child: Icon(icon, color: color, size: 22),
          ),
          const SizedBox(height: 6),
          Text(label, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold)),
        ],
      ),
    );
  }

  void _openChatSettingsSheet() {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: const Color(0xFF0F172A),
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheetState) => SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(18, 16, 18, 24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    Icon(Icons.palette_rounded, color: _chatTheme.accent),
                    const SizedBox(width: 8),
                    const Text(
                      'إعدادات وخصائص وألوان المحادثة (نمط واتساب عمر)',
                      style: TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: Colors.white),
                    ),
                  ],
                ),
                const SizedBox(height: 14),
                const Text('اختر لون وثيم المحادثة:',
                    style: TextStyle(fontSize: 12, color: Colors.white70, fontWeight: FontWeight.bold)),
                const SizedBox(height: 10),
                Wrap(
                  spacing: 10,
                  runSpacing: 10,
                  children: _presets.map((preset) {
                    final active = preset.id == _selectedThemeId;
                    return InkWell(
                      onTap: () async {
                        await _saveChatTheme(preset.id);
                        setSheetState(() {});
                      },
                      borderRadius: BorderRadius.circular(14),
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
                        decoration: BoxDecoration(
                          color: active ? preset.primary.withValues(alpha: 0.28) : const Color(0xFF1E293B),
                          borderRadius: BorderRadius.circular(14),
                          border: Border.all(
                            color: active ? preset.accent : Colors.white12,
                            width: active ? 2 : 1,
                          ),
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            CircleAvatar(radius: 8, backgroundColor: preset.accent),
                            const SizedBox(width: 7),
                            Text(
                              preset.name,
                              style: TextStyle(
                                fontSize: 11.5,
                                fontWeight: active ? FontWeight.bold : FontWeight.normal,
                                color: Colors.white,
                              ),
                            ),
                          ],
                        ),
                      ),
                    );
                  }).toList(),
                ),
                const SizedBox(height: 14),
                SwitchListTile(
                  value: _showWallpaperPattern,
                  activeThumbColor: _chatTheme.accent,
                  title: const Text('خلفية المحادثة المخصصة', style: TextStyle(fontSize: 12.5)),
                  subtitle: const Text('تفعيل التدرج والنمط اللوني لخلفية الدردشة', style: TextStyle(fontSize: 10.5)),
                  onChanged: (v) async {
                    await _toggleWallpaperPattern(v);
                    setSheetState(() {});
                  },
                ),
                ListTile(
                  leading: Icon(Icons.emoji_emotions_rounded, color: _chatTheme.accent),
                  title: const Text('إيموجي وملصقات سريعة', style: TextStyle(fontSize: 12.5)),
                  subtitle: const Text('فتح لوحة الإيموجي والملصقات أسفل الشاشة', style: TextStyle(fontSize: 10.5)),
                  onTap: () {
                    Navigator.pop(ctx);
                    setState(() => _showEmojiPanel = true);
                  },
                ),
                ListTile(
                  leading: const Icon(Icons.delete_sweep_rounded, color: C.red),
                  title: const Text('مسح رسائل هذه المحادثة', style: TextStyle(fontSize: 12.5, color: C.red)),
                  onTap: () async {
                    Navigator.pop(ctx);
                    if (_activeContact == null) return;
                    final k = _contactKey(_activeContact!);
                    await Db.instance.db.delete('local_chat_messages', where: 'peer_key = ?', whereArgs: [k]);
                    await _loadMessagesFor(_activeContact!, scrollBottom: false);
                  },
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  void _toggleRecording() {
    if (_activeContact == null) return;
    if (_isRecording) {
      _recordTimer?.cancel();
      final dur = _recordSeconds;
      setState(() {
        _isRecording = false;
        _recordSeconds = 0;
      });
      if (dur < 1) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('يرجى التحدث لثانية على الأقل ثم إيقاف التسجيل.')),
        );
        return;
      }
      final mm = (dur ~/ 60).toString().padLeft(2, '0');
      final ss = (dur % 60).toString().padLeft(2, '0');
      _sendMessage(overrideText: 'رسالة صوتية ($mm:$ss)', type: 'audio');
    } else {
      setState(() {
        _isRecording = true;
        _recordSeconds = 0;
        _showEmojiPanel = false;
      });
      _recordTimer = Timer.periodic(const Duration(seconds: 1), (_) {
        if (!mounted) return;
        setState(() => _recordSeconds++);
      });
    }
  }

  void _showMessageActions(RowMap msg) {
    final msgId = (msg['id'] as num?)?.toInt() ?? 0;
    final msgType = (msg['message_type'] ?? 'text').toString();
    final text = (msg['message'] ?? '').toString();

    showModalBottomSheet<void>(
      context: context,
      backgroundColor: const Color(0xFF0F172A),
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(22)),
      ),
      builder: (ctx) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Text('خيارات الرسالة',
                  style: TextStyle(fontSize: 14, fontWeight: FontWeight.bold, color: C.cyan)),
              const Divider(color: Colors.white12),
              if (msgType != 'audio')
                ListTile(
                  leading: const Icon(Icons.copy_rounded, color: C.cyan),
                  title: const Text('نسخ النص', style: TextStyle(fontSize: 13)),
                  onTap: () async {
                    Navigator.pop(ctx);
                    await Clipboard.setData(ClipboardData(text: text));
                    if (!mounted) return;
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(content: Text('تم نسخ النص')),
                    );
                  },
                ),
              ListTile(
                leading: const Icon(Icons.refresh_rounded, color: C.amber),
                title: const Text('إعادة إرسال', style: TextStyle(fontSize: 13)),
                onTap: () async {
                  Navigator.pop(ctx);
                  await _sendMessage(
                    overrideText: text,
                    type: msgType,
                    filePath: (msg['file_path'] ?? '').toString(),
                  );
                },
              ),
              ListTile(
                leading: const Icon(Icons.forward_rounded, color: C.green),
                title: const Text('إعادة توجيه', style: TextStyle(fontSize: 13)),
                onTap: () {
                  Navigator.pop(ctx);
                  _openForwardDialog(msg);
                },
              ),
              ListTile(
                leading: const Icon(Icons.delete_outline_rounded, color: C.red),
                title: const Text('حذف الرسالة', style: TextStyle(fontSize: 13, color: C.red)),
                onTap: () async {
                  Navigator.pop(ctx);
                  await Db.instance.db.delete('local_chat_messages', where: 'id = ?', whereArgs: [msgId]);
                  if (_activeContact != null) {
                    await _loadMessagesFor(_activeContact!, scrollBottom: false);
                  }
                },
              ),
            ],
          ),
        ),
      ),
    );
  }

  void _openForwardDialog(RowMap msg) {
    showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: C.card,
        title: const Text('إعادة توجيه إلى:', style: TextStyle(fontSize: 14, color: C.amber)),
        content: SizedBox(
          width: double.maxFinite,
          height: 260,
          child: ListView.builder(
            itemCount: _contacts.length,
            itemBuilder: (_, i) {
              final target = _contacts[i];
              return ListTile(
                dense: true,
                title: Text((target['name'] ?? '').toString(), style: const TextStyle(fontSize: 12.5)),
                subtitle: Text((target['subtitle'] ?? '').toString(), style: const TextStyle(fontSize: 10)),
                trailing: const Icon(Icons.send_rounded, size: 16, color: C.cyan),
                onTap: () async {
                  Navigator.pop(ctx);
                  final key = _contactKey(target);
                  await Db.instance.db.insert('local_chat_messages', {
                    'peer_key': key,
                    'sender_is_me': 1,
                    'message_type': (msg['message_type'] ?? 'text').toString(),
                    'message': (msg['message'] ?? '').toString(),
                    'file_path': (msg['file_path'] ?? '').toString(),
                    'is_read': 0,
                    'created_at': DateTime.now().toIso8601String(),
                  });
                  unawaited(_postToBackend({
                    'receiver_key': key,
                    'message_type': (msg['message_type'] ?? 'text').toString(),
                    'file_path': (msg['file_path'] ?? '').toString(),
                    'message': (msg['message'] ?? '').toString(),
                  }));
                  if (!mounted) return;
                  ScaffoldMessenger.of(context).showSnackBar(
                    SnackBar(content: Text('تم إعادة التوجيه إلى ${target['name']}')),
                  );
                },
              );
            },
          ),
        ),
      ),
    );
  }

  Future<void> _openWhatsApp(String phone) async {
    final p = phone.replaceAll(RegExp(r'[^0-9]'), '');
    if (p.isEmpty) return;
    final intl = (p.length == 9 && p.startsWith('7')) ? '967$p' : p;
    try {
      await launchUrl(Uri.parse('https://wa.me/$intl'), mode: LaunchMode.externalApplication);
    } catch (_) {}
  }

  Future<void> _dialPhone(String phone) async {
    final p = phone.replaceAll(RegExp(r'[^0-9+]'), '');
    if (p.isEmpty) return;
    try {
      await launchUrl(Uri.parse('tel:$p'), mode: LaunchMode.externalApplication);
    } catch (_) {}
  }

  void _startVoiceCall() {
    final contact = _activeContact;
    if (contact == null) return;
    _callTimer?.cancel();
    setState(() {
      _inCall = true;
      _isMuted = false;
      _isSpeakerOn = true;
      _callSeconds = 0;
      _callStatus = _serverUrl.isNotEmpty
          ? 'متصل صوتياً عبر خادم الشبكة...'
          : 'جاري الاتصال الصوتي المباشر...';
    });

    _callTimer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (!mounted) return;
      setState(() {
        _callSeconds++;
        if (_callSeconds == 2) {
          _callStatus = 'متصل الآن بالصوت 🔊';
        }
      });
    });
  }

  void _endVoiceCall() {
    _callTimer?.cancel();
    setState(() {
      _inCall = false;
      _callSeconds = 0;
    });
  }

  String _formatDuration(int sec) {
    final m = (sec ~/ 60).toString().padLeft(2, '0');
    final s = (sec % 60).toString().padLeft(2, '0');
    return '$m:$s';
  }

  Widget _buildAvatar(RowMap contact, {double radius = 20}) {
    final name = (contact['name'] ?? '؟').toString();
    final avatarPath = (contact['avatar'] ?? '').toString();
    final letter = name.isNotEmpty ? name.substring(0, 1) : '؟';

    if (avatarPath.isNotEmpty && File(avatarPath).existsSync()) {
      return CircleAvatar(
        radius: radius,
        backgroundImage: FileImage(File(avatarPath)),
      );
    }
    return CircleAvatar(
      radius: radius,
      backgroundColor: _chatTheme.primary.withValues(alpha: 0.28),
      child: Text(
        letter,
        style: TextStyle(fontSize: radius * 0.72, fontWeight: FontWeight.bold, color: _chatTheme.accent),
      ),
    );
  }

  Widget _buildReceiptIcon({required bool peerOnline, required bool isRead}) {
    if (!peerOnline && !isRead) {
      return const Text(
        '✓',
        style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.bold, color: Colors.white60),
      );
    }
    if (isRead) {
      return Text(
        '✓✓',
        style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.bold, color: _chatTheme.accent),
      );
    }
    return const Text(
      '✓✓',
      style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.bold, color: Colors.white70),
    );
  }

  Widget _buildEmojiAndStickerPanel() {
    return Container(
      height: 225,
      decoration: const BoxDecoration(
        color: Color(0xFF0B1320),
        border: Border(top: BorderSide(color: Colors.white12)),
      ),
      child: Column(
        children: [
          Row(
            children: [
              Expanded(
                child: TextButton.icon(
                  onPressed: () => setState(() => _panelTab = 0),
                  icon: const Icon(Icons.emoji_emotions_outlined, size: 17),
                  label: const Text('إيموجي', style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold)),
                  style: TextButton.styleFrom(
                    foregroundColor: _panelTab == 0 ? _chatTheme.accent : Colors.white60,
                  ),
                ),
              ),
              Expanded(
                child: TextButton.icon(
                  onPressed: () => setState(() => _panelTab = 1),
                  icon: const Icon(Icons.sticky_note_2_outlined, size: 17),
                  label: const Text('ملصقات', style: TextStyle(fontSize: 12, fontWeight: FontWeight.bold)),
                  style: TextButton.styleFrom(
                    foregroundColor: _panelTab == 1 ? _chatTheme.accent : Colors.white60,
                  ),
                ),
              ),
            ],
          ),
          Expanded(
            child: _panelTab == 0
                ? GridView.builder(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                    gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                      crossAxisCount: 6,
                      mainAxisSpacing: 6,
                      crossAxisSpacing: 6,
                    ),
                    itemCount: _emojis.length,
                    itemBuilder: (_, i) {
                      final em = _emojis[i];
                      return InkWell(
                        borderRadius: BorderRadius.circular(10),
                        onTap: () {
                          final pos = _msgCtrl.selection.baseOffset;
                          final cur = _msgCtrl.text;
                          if (pos < 0 || pos > cur.length) {
                            _msgCtrl.text = '$cur$em';
                          } else {
                            _msgCtrl.text = cur.replaceRange(pos, pos, em);
                          }
                          _msgCtrl.selection = TextSelection.collapsed(offset: _msgCtrl.text.length);
                        },
                        child: Center(child: Text(em, style: const TextStyle(fontSize: 22))),
                      );
                    },
                  )
                : GridView.builder(
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                    gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                      crossAxisCount: 4,
                      mainAxisSpacing: 8,
                      crossAxisSpacing: 8,
                      childAspectRatio: 0.9,
                    ),
                    itemCount: _stickers.length,
                    itemBuilder: (_, i) {
                      final st = _stickers[i];
                      return InkWell(
                        borderRadius: BorderRadius.circular(14),
                        onTap: () {
                          setState(() => _showEmojiPanel = false);
                          _sendMessage(
                            overrideText: '${st['emoji']} ${st['label']}',
                            type: 'sticker',
                          );
                        },
                        child: Container(
                          decoration: BoxDecoration(
                            color: const Color(0xFF1E293B),
                            borderRadius: BorderRadius.circular(14),
                            border: Border.all(color: Colors.white12),
                          ),
                          child: Column(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              Text(st['emoji']!, style: const TextStyle(fontSize: 26)),
                              const SizedBox(height: 3),
                              Text(
                                st['label']!,
                                textAlign: TextAlign.center,
                                style: const TextStyle(fontSize: 9.5, color: Colors.white70),
                              ),
                            ],
                          ),
                        ),
                      );
                    },
                  ),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return const Scaffold(body: Center(child: CircularProgressIndicator()));
    }

    if (_inCall && _activeContact != null) {
      final peerName = (_activeContact!['name'] ?? 'مكالمة صوتية').toString();
      final peerPhone = (_activeContact!['phone'] ?? '').toString();
      return Scaffold(
        backgroundColor: const Color(0xFF090F1D),
        body: SafeArea(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                const SizedBox(height: 12),
                Column(
                  children: [
                    Container(
                      padding: const EdgeInsets.all(6),
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        border: Border.all(color: _chatTheme.accent, width: 2),
                      ),
                      child: _buildAvatar(_activeContact!, radius: 44),
                    ),
                    const SizedBox(height: 16),
                    Text(peerName,
                        style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold, color: _chatTheme.accent)),
                    const SizedBox(height: 10),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 6),
                      decoration: BoxDecoration(
                        color: const Color(0xFF1E293B),
                        borderRadius: BorderRadius.circular(20),
                        border: Border.all(color: Colors.white12),
                      ),
                      child: Text(
                        _formatDuration(_callSeconds),
                        style: const TextStyle(fontSize: 22, fontWeight: FontWeight.bold, color: C.green),
                      ),
                    ),
                    const SizedBox(height: 10),
                    Text(_callStatus, style: const TextStyle(fontSize: 13, color: Colors.white70)),
                  ],
                ),
                Column(
                  children: [
                    Wrap(
                      spacing: 10,
                      runSpacing: 10,
                      alignment: WrapAlignment.center,
                      children: [
                        ElevatedButton.icon(
                          onPressed: () => setState(() => _isSpeakerOn = !_isSpeakerOn),
                          icon: Icon(_isSpeakerOn ? Icons.volume_up_rounded : Icons.hearing_rounded, size: 18),
                          label: Text(_isSpeakerOn ? 'مكبر الصوت مفعل' : 'السماعة العادية',
                              style: const TextStyle(fontSize: 12)),
                          style: ElevatedButton.styleFrom(
                            backgroundColor: _isSpeakerOn ? _chatTheme.accent : const Color(0xFF334155),
                            foregroundColor: Colors.black,
                          ),
                        ),
                        ElevatedButton.icon(
                          onPressed: () => setState(() => _isMuted = !_isMuted),
                          icon: Icon(_isMuted ? Icons.mic_off_rounded : Icons.mic_rounded, size: 18),
                          label: Text(_isMuted ? 'الميكروفون مكتوم' : 'الميكروفون مفعل',
                              style: const TextStyle(fontSize: 12)),
                          style: ElevatedButton.styleFrom(
                            backgroundColor: _isMuted ? C.amber : const Color(0xFF334155),
                            foregroundColor: _isMuted ? Colors.black : Colors.white,
                          ),
                        ),
                        if (peerPhone.isNotEmpty)
                          ElevatedButton.icon(
                            onPressed: () => _dialPhone(peerPhone),
                            icon: const Icon(Icons.phone_forwarded_rounded, size: 18),
                            label: const Text('اتصال هاتفي GSM', style: TextStyle(fontSize: 12)),
                            style: ElevatedButton.styleFrom(backgroundColor: C.green, foregroundColor: Colors.black),
                          ),
                      ],
                    ),
                    const SizedBox(height: 18),
                    SizedBox(
                      width: double.infinity,
                      child: ElevatedButton.icon(
                        onPressed: _endVoiceCall,
                        icon: const Icon(Icons.call_end_rounded),
                        label: const Text('إنهاء المكالمة', style: TextStyle(fontWeight: FontWeight.bold)),
                        style: ElevatedButton.styleFrom(
                          backgroundColor: C.red,
                          foregroundColor: Colors.white,
                          padding: const EdgeInsets.symmetric(vertical: 14),
                        ),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
      );
    }

    if (_activeContact != null) {
      final contact = _activeContact!;
      final name = (contact['name'] ?? '').toString();
      final phone = (contact['phone'] ?? '').toString();
      final key = _contactKey(contact);
      final online = _onlineMap[key] ?? false;

      return Scaffold(
        backgroundColor: _chatTheme.bgDark,
        appBar: AppBar(
          backgroundColor: _chatTheme.primary,
          leading: IconButton(
            icon: const Icon(Icons.arrow_back_rounded),
            onPressed: () => setState(() {
              _activeContact = null;
              _showEmojiPanel = false;
            }),
          ),
          titleSpacing: 0,
          title: Row(
            children: [
              _buildAvatar(contact, radius: 18),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(name, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.bold)),
                    Text(
                      _peerTyping ? 'يكتب الآن...' : (online ? 'متصل الآن' : 'غير متصل'),
                      style: TextStyle(fontSize: 10.5, color: online ? C.green : Colors.white70),
                    ),
                  ],
                ),
              ),
            ],
          ),
          actions: [
            if (phone.isNotEmpty)
              IconButton(
                icon: const Icon(Icons.chat_rounded, color: Colors.white, size: 20),
                tooltip: 'واتساب',
                onPressed: () => _openWhatsApp(phone),
              ),
            IconButton(
              icon: const Icon(Icons.call_rounded, color: Colors.white),
              tooltip: 'مكالمة صوتية',
              onPressed: _startVoiceCall,
            ),
            IconButton(
              icon: const Icon(Icons.more_vert_rounded, color: Colors.white),
              tooltip: 'إعدادات وألوان المحادثة',
              onPressed: _openChatSettingsSheet,
            ),
          ],
        ),
        body: Container(
          decoration: BoxDecoration(
            gradient: _showWallpaperPattern
                ? LinearGradient(
                    begin: Alignment.topCenter,
                    end: Alignment.bottomCenter,
                    colors: [_chatTheme.wallpaperTint, _chatTheme.bgDark],
                  )
                : null,
          ),
          child: Column(
            children: [
              Expanded(
                child: _messages.isEmpty
                    ? const Center(
                        child: Text('لا توجد رسائل. ابدأ المحادثة الآن!',
                            style: TextStyle(color: Colors.white54, fontSize: 12.5)),
                      )
                    : ListView.builder(
                        controller: _msgScroll,
                        padding: const EdgeInsets.all(12),
                        itemCount: _messages.length,
                        itemBuilder: (_, i) {
                          final m = _messages[i];
                          final isMe = ((m['sender_is_me'] as num?)?.toInt() ?? 1) == 1;
                          final mType = (m['message_type'] ?? 'text').toString();
                          final isAudio = mType == 'audio';
                          final isSticker = mType == 'sticker';
                          final isRead = ((m['is_read'] as num?)?.toInt() ?? 0) == 1;
                          final created = (m['created_at'] ?? '').toString();
                          final hhmm = created.length >= 16 ? created.substring(11, 16) : '';

                          return Align(
                            alignment: isMe ? Alignment.centerRight : Alignment.centerLeft,
                            child: GestureDetector(
                              onLongPress: () => _showMessageActions(m),
                              child: Container(
                                margin: const EdgeInsets.only(bottom: 8),
                                padding: EdgeInsets.symmetric(
                                  horizontal: isSticker ? 16 : 12,
                                  vertical: isSticker ? 12 : 8,
                                ),
                                constraints: BoxConstraints(maxWidth: MediaQuery.of(context).size.width * 0.78),
                                decoration: BoxDecoration(
                                  gradient: isMe
                                      ? LinearGradient(
                                          colors: [_chatTheme.myBubbleStart, _chatTheme.myBubbleEnd],
                                        )
                                      : null,
                                  color: isMe ? null : _chatTheme.peerBubble,
                                  borderRadius: BorderRadius.only(
                                    topLeft: const Radius.circular(16),
                                    topRight: const Radius.circular(16),
                                    bottomLeft: Radius.circular(isMe ? 16 : 2),
                                    bottomRight: Radius.circular(isMe ? 2 : 16),
                                  ),
                                ),
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Row(
                                      mainAxisSize: MainAxisSize.min,
                                      crossAxisAlignment: CrossAxisAlignment.start,
                                      children: [
                                        if (isAudio) ...[
                                          Icon(Icons.graphic_eq_rounded, size: 18, color: _chatTheme.accent),
                                          const SizedBox(width: 6),
                                        ],
                                        Flexible(
                                          child: Text(
                                            (m['message'] ?? '').toString(),
                                            style: TextStyle(
                                              fontSize: isSticker ? 18 : 13,
                                              fontWeight: isSticker ? FontWeight.bold : FontWeight.normal,
                                              color: Colors.white,
                                            ),
                                          ),
                                        ),
                                        const SizedBox(width: 4),
                                        InkWell(
                                          onTap: () => _showMessageActions(m),
                                          child: const Icon(Icons.more_vert_rounded, size: 16, color: Colors.white70),
                                        ),
                                      ],
                                    ),
                                    const SizedBox(height: 4),
                                    Row(
                                      mainAxisSize: MainAxisSize.min,
                                      children: [
                                        Text(hhmm, style: const TextStyle(fontSize: 9.5, color: Colors.white70)),
                                        if (isMe) ...[
                                          const SizedBox(width: 4),
                                          _buildReceiptIcon(peerOnline: online, isRead: isRead),
                                        ],
                                      ],
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          );
                        },
                      ),
              ),
              Container(
                padding: const EdgeInsets.fromLTRB(6, 8, 8, 10),
                decoration: const BoxDecoration(
                  color: Color(0xFF0F172A),
                  border: Border(top: BorderSide(color: Colors.white12)),
                ),
                child: Row(
                  children: [
                    IconButton(
                      onPressed: () {
                        FocusScope.of(context).unfocus();
                        setState(() => _showEmojiPanel = !_showEmojiPanel);
                      },
                      icon: Icon(
                        _showEmojiPanel ? Icons.keyboard_rounded : Icons.emoji_emotions_outlined,
                        color: _chatTheme.accent,
                      ),
                      tooltip: 'إيموجي وملصقات',
                    ),
                    IconButton(
                      onPressed: _openAttachmentsSheet,
                      icon: const Icon(Icons.attach_file_rounded, color: Colors.white70),
                      tooltip: 'مرفقات',
                    ),
                    Expanded(
                      child: TextField(
                        controller: _msgCtrl,
                        minLines: 1,
                        maxLines: 4,
                        onTap: () {
                          if (_showEmojiPanel) setState(() => _showEmojiPanel = false);
                        },
                        decoration: InputDecoration(
                          hintText: _isRecording
                              ? 'جاري التسجيل الصوتي (${_formatDuration(_recordSeconds)})...'
                              : 'اكتب رسالة...',
                          contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                        ),
                        onSubmitted: (_) => _sendMessage(),
                      ),
                    ),
                    const SizedBox(width: 4),
                    IconButton(
                      onPressed: _toggleRecording,
                      icon: Icon(
                        _isRecording ? Icons.stop_circle_rounded : Icons.mic_rounded,
                        color: _isRecording ? C.red : C.amber,
                      ),
                      tooltip: _isRecording ? 'إيقاف وإرسال التسجيل' : 'تسجيل صوتي',
                    ),
                    CircleAvatar(
                      backgroundColor: _chatTheme.accent,
                      child: IconButton(
                        icon: const Icon(Icons.send_rounded, color: Colors.black, size: 19),
                        onPressed: () => _sendMessage(),
                      ),
                    ),
                  ],
                ),
              ),
              if (_showEmojiPanel) _buildEmojiAndStickerPanel(),
            ],
          ),
        ),
      );
    }

    final filtered = _contacts.where((c) {
      final kind = (c['kind'] ?? 'sub').toString();
      if (_roleFilter == 'staff' && kind != 'staff') return false;
      if (_roleFilter == 'sub' && kind != 'sub') return false;
      if (_q.isEmpty) return true;
      return (c['name'] ?? '').toString().toLowerCase().contains(_q.toLowerCase()) ||
          (c['phone'] ?? '').toString().contains(_q) ||
          (c['subtitle'] ?? '').toString().toLowerCase().contains(_q.toLowerCase());
    }).toList();

    return Scaffold(
      appBar: AppBar(
        backgroundColor: _chatTheme.primary,
        title: const Text('المحادثات والاتصال'),
        actions: [
          IconButton(
            icon: const Icon(Icons.palette_rounded),
            tooltip: 'ألوان وخصائص المحادثة',
            onPressed: _openChatSettingsSheet,
          ),
          IconButton(
            icon: const Icon(Icons.refresh_rounded),
            tooltip: 'تحديث',
            onPressed: _loadContacts,
          ),
        ],
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(12, 12, 12, 6),
            child: TextField(
              onChanged: (v) => setState(() => _q = v.trim()),
              decoration: const InputDecoration(
                hintText: 'ابحث باسم المشترك أو الموظف أو رقمه...',
                prefixIcon: Icon(Icons.search_rounded, size: 20),
              ),
            ),
          ),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
            child: Row(
              children: [
                ChoiceChip(
                  label: const Text('الكل', style: TextStyle(fontSize: 11.5)),
                  selected: _roleFilter == 'all',
                  selectedColor: _chatTheme.primary,
                  onSelected: (_) => setState(() => _roleFilter = 'all'),
                ),
                const SizedBox(width: 8),
                ChoiceChip(
                  label: const Text('المستخدمون والموظفون', style: TextStyle(fontSize: 11.5)),
                  selected: _roleFilter == 'staff',
                  selectedColor: _chatTheme.primary,
                  onSelected: (_) => setState(() => _roleFilter = 'staff'),
                ),
                const SizedBox(width: 8),
                ChoiceChip(
                  label: const Text('المشتركون', style: TextStyle(fontSize: 11.5)),
                  selected: _roleFilter == 'sub',
                  selectedColor: _chatTheme.primary,
                  onSelected: (_) => setState(() => _roleFilter = 'sub'),
                ),
              ],
            ),
          ),
          Expanded(
            child: filtered.isEmpty
                ? const Center(
                    child: Text('لا توجد محادثات', style: TextStyle(color: Colors.white54, fontSize: 13)))
                : ListView.builder(
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                    itemCount: filtered.length,
                    itemBuilder: (_, i) {
                      final c = filtered[i];
                      final key = _contactKey(c);
                      final online = _onlineMap[key] ?? false;
                      final unread = _unreadMap[key] ?? 0;
                      final phone = (c['phone'] ?? '').toString();
                      final isStaff = (c['kind'] ?? 'sub').toString() == 'staff';

                      return Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: InkWell(
                          onTap: () => _openChat(c),
                          borderRadius: BorderRadius.circular(14),
                          child: PanelCard(
                            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                            child: Row(
                              children: [
                                Stack(
                                  children: [
                                    _buildAvatar(c, radius: 20),
                                    Positioned(
                                      bottom: 0,
                                      right: 0,
                                      child: Container(
                                        width: 11,
                                        height: 11,
                                        decoration: BoxDecoration(
                                          color: online ? C.green : Colors.grey,
                                          shape: BoxShape.circle,
                                          border: Border.all(color: const Color(0xFF0F172A), width: 2),
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                                const SizedBox(width: 12),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Row(
                                        children: [
                                          Flexible(
                                            child: Text(
                                              (c['name'] ?? '').toString(),
                                              style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.bold),
                                            ),
                                          ),
                                          const SizedBox(width: 6),
                                          Container(
                                            padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1),
                                            decoration: BoxDecoration(
                                              color: isStaff
                                                  ? _chatTheme.primary.withValues(alpha: 0.25)
                                                  : Colors.white10,
                                              borderRadius: BorderRadius.circular(6),
                                            ),
                                            child: Text(
                                              isStaff ? 'مستخدم' : 'مشترك',
                                              style: TextStyle(
                                                fontSize: 9,
                                                color: isStaff ? _chatTheme.accent : Colors.white70,
                                              ),
                                            ),
                                          ),
                                        ],
                                      ),
                                      const SizedBox(height: 2),
                                      Text(
                                        online ? 'متصل الآن • ${c['subtitle']}' : (c['subtitle'] ?? '').toString(),
                                        style: TextStyle(
                                          fontSize: 10.5,
                                          color: online ? C.green : Colors.white54,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                                if (unread > 0)
                                  Container(
                                    margin: const EdgeInsets.only(left: 6),
                                    padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                                    decoration: BoxDecoration(
                                      color: C.red,
                                      borderRadius: BorderRadius.circular(12),
                                    ),
                                    child: Text(
                                      unread > 99 ? '99+' : '$unread',
                                      style: const TextStyle(
                                          fontSize: 10.5, fontWeight: FontWeight.bold, color: Colors.white),
                                    ),
                                  ),
                                IconButton(
                                  icon: const Icon(Icons.call_rounded, size: 19, color: C.green),
                                  tooltip: 'اتصال صوتي',
                                  onPressed: () async {
                                    await _openChat(c);
                                    _startVoiceCall();
                                  },
                                ),
                                if (phone.isNotEmpty)
                                  IconButton(
                                    icon: Icon(Icons.chat_rounded, size: 19, color: _chatTheme.accent),
                                    tooltip: 'واتساب',
                                    onPressed: () => _openWhatsApp(phone),
                                  ),
                              ],
                            ),
                          ),
                        ),
                      );
                    },
                  ),
          ),
        ],
      ),
    );
  }
}