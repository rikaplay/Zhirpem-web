package com.RIKAPLAY.zhirpem_app

import android.content.Context
import android.net.Uri
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.PhotoCamera
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import coil.compose.AsyncImage
import com.google.firebase.firestore.FirebaseFirestore

const val GROUP_MAX_MEMBERS = 75
private const val GROUP_PREFIX = "group-" // без «_», чтобы не путать с личными чатами «userA_userB»

fun isGroupChatId(chatId: String) = chatId.startsWith(GROUP_PREFIX)

/** Участники документа чата без небезопасных приведений типов */
private fun participantsOf(value: Any?): List<String> = (value as? List<*>)?.filterIsInstance<String>().orEmpty()

private fun myUsername(context: Context) =
    context.getSharedPreferences("user_session", Context.MODE_PRIVATE).getString("username", "") ?: ""

private fun toast(context: Context, text: String) = Toast.makeText(context, text, Toast.LENGTH_SHORT).show()

data class UserBrief(val name: String, val avatarUrl: String?)

/** Имена и аватарки участников кешируются: список чатов и сообщения не грузят их повторно */
private val userCache = mutableStateMapOf<String, UserBrief>()

@Composable
fun rememberUserBrief(username: String): UserBrief {
    LaunchedEffect(username) {
        if (username.isNotEmpty() && username !in userCache) {
            FirebaseFirestore.getInstance().collection("users").document(username).get().addOnSuccessListener {
                userCache[username] = UserBrief(it.getString("name") ?: username, it.getString("avatarUrl"))
            }
        }
    }
    return userCache[username] ?: UserBrief(username, null)
}

@Composable
fun MemberAvatar(username: String, size: Dp, modifier: Modifier = Modifier) {
    val user = rememberUserBrief(username)
    Box(
        modifier.size(size).clip(CircleShape).background(MaterialTheme.colorScheme.surfaceVariant),
        contentAlignment = Alignment.Center
    ) {
        if (!user.avatarUrl.isNullOrEmpty()) {
            AsyncImage(CloudinaryUrls.avatar(user.avatarUrl), null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
        } else {
            Text(user.name.take(1).uppercase(), fontSize = (size.value * .42f).sp, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
        }
    }
}

/** Своя аватарка группы, а если её нет: кружки первых участников (не больше четырёх) */
@Composable
fun GroupAvatar(avatarUrl: String?, participants: List<String>, size: Dp) {
    if (!avatarUrl.isNullOrEmpty()) {
        AsyncImage(CloudinaryUrls.avatar(avatarUrl), "Аватар группы", Modifier.size(size).clip(CircleShape), contentScale = ContentScale.Crop)
        return
    }
    val members = participants.take(4)
    val places = when (members.size) {
        0, 1 -> listOf(Alignment.Center)
        2 -> listOf(Alignment.TopStart, Alignment.BottomEnd)
        3 -> listOf(Alignment.TopCenter, Alignment.BottomStart, Alignment.BottomEnd)
        else -> listOf(Alignment.TopStart, Alignment.TopEnd, Alignment.BottomStart, Alignment.BottomEnd)
    }
    val circle = when (members.size) {
        0, 1 -> size
        2 -> size * .64f
        3 -> size * .54f
        else -> size * .5f
    }
    Box(Modifier.size(size)) {
        members.forEachIndexed { i, username ->
            MemberAvatar(username, circle, Modifier.align(places[i]).border(1.dp, MaterialTheme.colorScheme.background, CircleShape))
        }
    }
}

/** Поиск людей по юзернейму, общий для создания группы и добавления участников */
@Composable
private fun ColumnScope.UserSearch(exclude: Collection<String>, onPick: (String) -> Unit) {
    var query by remember { mutableStateOf("") }
    var found by remember { mutableStateOf(listOf<String>()) }

    LaunchedEffect(query) {
        val q = query.trim().lowercase()
        if (q.length < 2) { found = emptyList(); return@LaunchedEffect }
        kotlinx.coroutines.delay(250)
        FirebaseFirestore.getInstance().collection("users")
            .whereGreaterThanOrEqualTo("username", q)
            .whereLessThanOrEqualTo("username", q + "\uf8ff")
            .limit(30)
            .get()
            .addOnSuccessListener { snap ->
                if (query.trim().lowercase() != q) return@addOnSuccessListener
                snap.documents.forEach { userCache[it.id] = UserBrief(it.getString("name") ?: it.id, it.getString("avatarUrl")) }
                found = snap.documents.map { it.id }
            }
    }

    OutlinedTextField(query, { query = it }, placeholder = { Text("Поиск по юзернейму") }, singleLine = true, modifier = Modifier.fillMaxWidth())
    LazyColumn(Modifier.weight(1f)) {
        items(found.filter { it !in exclude }, key = { it }) { username ->
            Row(Modifier.fillMaxWidth().clickable { onPick(username) }.padding(vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                MemberAvatar(username, 40.dp)
                Spacer(Modifier.width(12.dp))
                Column {
                    Text(rememberUserBrief(username).name, fontWeight = FontWeight.Medium)
                    Text("@$username", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurface.copy(alpha = .5f))
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun FullScreen(title: String, onClose: () -> Unit, actions: @Composable RowScope.() -> Unit = {}, content: @Composable ColumnScope.() -> Unit) {
    Dialog(onDismissRequest = onClose, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Scaffold(
            topBar = {
                TopAppBar(
                    title = { Text(title, fontWeight = FontWeight.Bold) },
                    navigationIcon = { IconButton(onClick = onClose) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Назад") } },
                    actions = actions
                )
            }
        ) { padding ->
            Column(Modifier.fillMaxSize().padding(padding).imePadding().padding(horizontal = 16.dp), content = content)
        }
    }
}

/** Выбор картинки и загрузка в Cloudinary */
@Composable
private fun rememberImagePicker(onBusy: (Boolean) -> Unit, onUrl: (String) -> Unit): () -> Unit {
    val context = LocalContext.current
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri: Uri? ->
        if (uri != null) {
            onBusy(true)
            uploadImageToCloudinary(
                context = context, imageUri = uri, mediaType = MediaType.IMAGE,
                cloudName = "dcwp4nm3e", uploadPreset = "ProfilePIC",
                onSuccess = { onBusy(false); onUrl(it) },
                onError = { onBusy(false); toast(context, "Не удалось загрузить фото") }
            )
        }
    }
    return { launcher.launch("image/*") }
}

@Composable
private fun EditableAvatar(avatarUrl: String?, members: List<String>, busy: Boolean, onClick: (() -> Unit)?) {
    Box(
        Modifier.size(96.dp).clip(CircleShape).clickable(enabled = onClick != null && !busy) { onClick?.invoke() },
        contentAlignment = Alignment.Center
    ) {
        GroupAvatar(avatarUrl, members, 96.dp)
        if (busy) CircularProgressIndicator()
        else if (onClick != null) Icon(Icons.Default.PhotoCamera, "Сменить аватарку", Modifier.align(Alignment.BottomCenter).padding(4.dp).size(22.dp))
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CreateGroupDialog(onDismiss: () -> Unit, onCreated: (String) -> Unit) {
    val context = LocalContext.current
    val me = remember { myUsername(context) }
    var name by remember { mutableStateOf("") }
    var avatar by remember { mutableStateOf<String?>(null) }
    var members by remember { mutableStateOf(listOf<String>()) }
    var busy by remember { mutableStateOf(false) }
    var creating by remember { mutableStateOf(false) }
    val pickImage = rememberImagePicker({ busy = it }) { avatar = it }

    FullScreen("Новая группа", onDismiss, actions = {
        TextButton(
            enabled = name.isNotBlank() && members.isNotEmpty() && !busy && !creating,
            onClick = {
                creating = true
                val id = GROUP_PREFIX + java.util.UUID.randomUUID().toString()
                val now = System.currentTimeMillis()
                FirebaseFirestore.getInstance().collection("chats").document(id).set(
                    mapOf(
                        "id" to id, "group" to true, "name" to name.trim(), "avatarUrl" to avatar,
                        "description" to "", "ownerId" to me, "participants" to listOf(me) + members,
                        "lastMessage" to "Группа создана", "lastMessageTimestamp" to now
                    )
                ).addOnSuccessListener { onCreated(id) }
                    .addOnFailureListener { creating = false; toast(context, "Не удалось создать группу") }
            }
        ) { Text("Создать", fontWeight = FontWeight.Bold) }
    }) {
        Box(Modifier.align(Alignment.CenterHorizontally).padding(8.dp)) {
            EditableAvatar(avatar, listOf(me) + members, busy, pickImage)
        }
        OutlinedTextField(name, { if (it.length <= 60) name = it }, placeholder = { Text("Название группы") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        Text("Участники: ${members.size + 1} из $GROUP_MAX_MEMBERS", fontSize = 13.sp, modifier = Modifier.padding(vertical = 8.dp))
        if (members.isNotEmpty()) {
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                members.forEach { username ->
                    InputChip(
                        selected = false,
                        onClick = { members = members - username },
                        label = { Text(rememberUserBrief(username).name) },
                        trailingIcon = { Icon(Icons.Default.Close, "Убрать", Modifier.size(16.dp)) }
                    )
                }
            }
        }
        UserSearch(exclude = members + me) {
            if (members.size + 1 < GROUP_MAX_MEMBERS) members = members + it
            else toast(context, "В группе может быть не больше $GROUP_MAX_MEMBERS человек")
        }
    }
}

/** Добавление в транзакции: два человека одновременно не превысят лимит */
private fun addMember(context: Context, chatId: String, username: String) {
    val db = FirebaseFirestore.getInstance()
    val ref = db.collection("chats").document(chatId)
    db.runTransaction { t ->
        val next = (participantsOf(t.get(ref).get("participants")) + username).distinct()
        check(next.size <= GROUP_MAX_MEMBERS)
        t.update(ref, "participants", next)
    }.addOnFailureListener { toast(context, "Не удалось добавить. Лимит: $GROUP_MAX_MEMBERS человек") }
}

/** Удаление или выход; права владельца переходят следующему, пустая группа удаляется */
private fun removeMember(context: Context, chatId: String, username: String) {
    val db = FirebaseFirestore.getInstance()
    val ref = db.collection("chats").document(chatId)
    db.runTransaction { t ->
        val snap = t.get(ref)
        val next = participantsOf(snap.get("participants")) - username
        if (next.isEmpty()) t.delete(ref)
        else {
            val owner = snap.getString("ownerId").takeIf { it != username } ?: next.first()
            t.update(ref, mapOf("participants" to next, "ownerId" to owner))
        }
    }.addOnFailureListener { toast(context, "Не удалось выполнить действие") }
}

/** Карточка группы: название, описание, аватарка, оформление и участники */
@Composable
fun GroupInfoDialog(chat: Chat, onDismiss: () -> Unit, onOpenAppearance: () -> Unit, onOpenProfile: (String) -> Unit) {
    val context = LocalContext.current
    val me = remember { myUsername(context) }
    val isOwner = chat.ownerId == me
    val ref = remember(chat.id) { FirebaseFirestore.getInstance().collection("chats").document(chat.id) }
    var name by remember(chat.name) { mutableStateOf(chat.name) }
    var description by remember(chat.description) { mutableStateOf(chat.description) }
    var busy by remember { mutableStateOf(false) }
    var adding by remember { mutableStateOf(false) }
    var removing by remember { mutableStateOf<String?>(null) }
    val pickImage = rememberImagePicker({ busy = it }) { ref.update("avatarUrl", it) }

    FullScreen("Группа", onDismiss, actions = {
        if (isOwner && (name.trim() != chat.name || description.trim() != chat.description)) {
            TextButton(enabled = name.isNotBlank(), onClick = { ref.update(mapOf("name" to name.trim(), "description" to description.trim())) }) {
                Text("Сохранить", fontWeight = FontWeight.Bold)
            }
        }
    }) {
        LazyColumn(Modifier.weight(1f)) {
            item {
                Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
                    EditableAvatar(chat.avatarUrl, chat.participants, busy, if (isOwner) pickImage else null)
                    if (isOwner && !chat.avatarUrl.isNullOrEmpty()) {
                        TextButton(onClick = { ref.update("avatarUrl", null) }) { Text("Убрать аватарку") }
                    }
                    Spacer(Modifier.height(8.dp))
                    OutlinedTextField(name, { if (it.length <= 60) name = it }, label = { Text("Название") }, readOnly = !isOwner, singleLine = true, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(description, { if (it.length <= 250) description = it }, label = { Text("Описание") }, readOnly = !isOwner, modifier = Modifier.fillMaxWidth())
                    if (isOwner) {
                        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                            Text("Участники могут постить от лица группы", Modifier.weight(1f))
                            Switch(checked = chat.membersCanPost, onCheckedChange = { ref.update("membersCanPost", it) })
                        }
                        OutlinedButton(onClick = onOpenAppearance, modifier = Modifier.fillMaxWidth().padding(top = 8.dp)) { Text("Оформление: цвет, обои, таймер") }
                    }
                    Row(Modifier.fillMaxWidth().padding(top = 16.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text("Участники: ${chat.participants.size} из $GROUP_MAX_MEMBERS", fontWeight = FontWeight.Bold)
                        if (chat.participants.size < GROUP_MAX_MEMBERS) TextButton(onClick = { adding = true }) { Text("Добавить") }
                    }
                }
            }
            items(chat.participants, key = { it }) { username ->
                Row(Modifier.fillMaxWidth().clickable { onOpenProfile(username) }.padding(vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                    MemberAvatar(username, 40.dp)
                    Spacer(Modifier.width(12.dp))
                    Column(Modifier.weight(1f)) {
                        Text(rememberUserBrief(username).name, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text(if (username == chat.ownerId) "владелец" else "@$username", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurface.copy(alpha = .5f))
                    }
                    if (isOwner && username != me) IconButton(onClick = { removing = username }) { Icon(Icons.Default.Close, "Удалить из группы") }
                }
            }
            item {
                TextButton(onClick = { removing = me }, modifier = Modifier.fillMaxWidth().padding(vertical = 8.dp)) {
                    Text("Выйти из группы", color = MaterialTheme.colorScheme.error)
                }
            }
        }
    }

    if (adding) {
        FullScreen("Добавить участника", { adding = false }) {
            UserSearch(exclude = chat.participants) { addMember(context, chat.id, it); adding = false }
        }
    }

    removing?.let { username ->
        AlertDialog(
            onDismissRequest = { removing = null },
            title = { Text(if (username == me) "Выйти из группы?" else "Удалить @$username?") },
            confirmButton = {
                TextButton(onClick = { removing = null; removeMember(context, chat.id, username) }) {
                    Text(if (username == me) "Выйти" else "Удалить", color = MaterialTheme.colorScheme.error)
                }
            },
            dismissButton = { TextButton(onClick = { removing = null }) { Text("Отмена") } }
        )
    }
}

/** Группа, от имени которой публикуется пост */
data class GroupAuthor(val id: String, val name: String, val avatarUrl: String?)

/** Выбор автора поста: «Я» или группа, где мне можно публиковать */
@Composable
fun GroupAuthorPicker(selected: GroupAuthor?, onSelect: (GroupAuthor?) -> Unit) {
    val context = LocalContext.current
    val me = remember { myUsername(context) }
    var groups by remember { mutableStateOf(listOf<GroupAuthor>()) }
    LaunchedEffect(me) {
        FirebaseFirestore.getInstance().collection("chats").whereArrayContains("participants", me).get().addOnSuccessListener { snap ->
            groups = snap.documents
                .filter { it.getBoolean("group") == true && (it.getString("ownerId") == me || it.getBoolean("membersCanPost") == true) }
                .map { GroupAuthor(it.id, it.getString("name") ?: "Группа", it.getString("avatarUrl")) }
        }
    }
    if (groups.isEmpty()) return
    Row(
        Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = 16.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        FilterChip(selected = selected == null, onClick = { onSelect(null) }, label = { Text("От себя") })
        groups.forEach { g ->
            FilterChip(selected = selected?.id == g.id, onClick = { onSelect(g) }, label = { Text(g.name) })
        }
    }
}
