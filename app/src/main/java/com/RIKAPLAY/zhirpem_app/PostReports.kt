package com.RIKAPLAY.zhirpem_app

import android.widget.Toast
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.google.firebase.firestore.FirebaseFirestore

// Жалобы на посты: перенос из web/src/lib/reports.ts (тот же формат документа moderation_reports, type = POST)

val POST_REPORT_REASONS = listOf(
    "Спам или реклама", "Оскорбления или травля", "Неприемлемый контент", "Мошенничество", "Другое"
)

/** Одна жалоба от одного пользователя на один пост (id = post_{postId}_{me}) */
fun reportPost(db: FirebaseFirestore, post: Post, me: String, reason: String, onResult: (Boolean) -> Unit) {
    val author = post.handle.replace("@", "").trim()
    if (post.id.isEmpty() || author.isEmpty() || me.isEmpty()) { onResult(false); return }
    val id = "post_${post.id}_$me"
    val data = hashMapOf<String, Any>(
        "id" to id, "type" to "POST", "userId" to author, "reporter" to me, "postId" to post.id,
        "reason" to reason,
        "triggerMessage" to post.text.take(400).ifEmpty { "Пост без текста" },
        "timestamp" to System.currentTimeMillis(), "status" to "PENDING"
    )
    db.collection("moderation_reports").document(id).set(data)
        .addOnSuccessListener { onResult(true) }
        .addOnFailureListener { onResult(false) }
}

@Composable
fun ReportPostDialog(post: Post, me: String, onDismiss: () -> Unit) {
    val context = LocalContext.current
    val db = FirebaseFirestore.getInstance()
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Пожаловаться на пост") },
        text = {
            Column {
                POST_REPORT_REASONS.forEach { reason ->
                    TextButton(
                        onClick = {
                            onDismiss()
                            reportPost(db, post, me, reason) { ok ->
                                Toast.makeText(
                                    context,
                                    if (ok) "Жалоба отправлена на рассмотрение" else "Не удалось отправить жалобу",
                                    Toast.LENGTH_SHORT
                                ).show()
                            }
                        },
                        modifier = Modifier.fillMaxWidth()
                    ) { Text(reason, modifier = Modifier.fillMaxWidth()) }
                }
            }
        },
        confirmButton = {},
        dismissButton = { TextButton(onClick = onDismiss) { Text("Отмена") } }
    )
}

/** Кнопки модератора для жалобы на пост: удалить пост / бан автора / отклонить */
@Composable
fun PostReportAdminActions(db: FirebaseFirestore, report: Map<String, Any>, onBan: () -> Unit) {
    val reportId = report["id"] as? String ?: return
    val postId = report["postId"] as? String ?: ""
    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Button(
            onClick = {
                if (postId.isNotEmpty()) db.collection("zhirpem_posts").document(postId).delete()
                db.collection("moderation_reports").document(reportId).update("status", "RESOLVED_DELETED")
            },
            colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error),
            contentPadding = PaddingValues(horizontal = 6.dp),
            modifier = Modifier.weight(1f)
        ) { Text("Удалить пост", fontSize = 12.sp) }
        Button(
            onClick = onBan,
            colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.errorContainer),
            contentPadding = PaddingValues(horizontal = 6.dp),
            modifier = Modifier.weight(1f)
        ) { Text("Бан автора", fontSize = 12.sp, color = MaterialTheme.colorScheme.onErrorContainer) }
        Button(
            onClick = { db.collection("moderation_reports").document(reportId).update("status", "DISMISSED") },
            colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.secondaryContainer),
            contentPadding = PaddingValues(horizontal = 6.dp),
            modifier = Modifier.weight(1f)
        ) { Text("Отклонить", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSecondaryContainer) }
    }
}
