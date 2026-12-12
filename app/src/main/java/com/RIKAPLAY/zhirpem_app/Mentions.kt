package com.RIKAPLAY.zhirpem_app

import android.content.Context
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import com.google.firebase.firestore.FirebaseFirestore

// @упоминания: порт web/src/lib/mentions.ts (тот же формат уведомления type = MENTION)

private val MENTION_OR_TAG = Regex("#[a-zA-Zа-яА-Я0-9_]+|@[\\p{L}\\p{N}_.]{2,30}")
private const val MAX_MENTIONS = 5

/** @ — начало упоминания, если перед ним не буква/цифра (иначе это почта a@b.ru) */
private fun mentionStarts(text: String, i: Int) = i == 0 || !(text[i - 1].isLetterOrDigit() || text[i - 1] == '_' || text[i - 1] == '.')

fun extractMentions(text: String): List<String> =
    MENTION_OR_TAG.findAll(text)
        .filter { it.value[0] == '@' && mentionStarts(text, it.range.first) }
        .map { it.value.drop(1).trimEnd('.').lowercase() }
        .filter { it.length >= 2 }
        .distinct().take(MAX_MENTIONS).toList()

/** Уведомление MENTION каждому упомянутому; skip — кто уже получил COMMENT по этому тексту */
fun notifyMentions(db: FirebaseFirestore, context: Context, text: String, postId: String, skip: Set<String> = emptySet()) {
    val prefs = context.getSharedPreferences("user_session", Context.MODE_PRIVATE)
    val me = prefs.getString("username", "") ?: ""
    if (me.isEmpty()) return
    val name = prefs.getString("name", "Аноним") ?: "Аноним"
    val avatar = prefs.getString("avatarUrl", "") ?: ""
    val skipLower = skip.map { it.lowercase() }.toSet()
    extractMentions(text).filter { it != me.lowercase() && it !in skipLower }.forEach { receiver ->
        sendNotification(db, me, name, avatar, receiver, "MENTION", text.take(200), postId, text.take(80))
    }
}

/** Текст с подсветкой #тегов (аннотация HASHTAG) и @ников (аннотация MENTION) */
fun richText(text: String, hashtagColor: Color, mentionColor: Color): AnnotatedString = buildAnnotatedString {
    var last = 0
    MENTION_OR_TAG.findAll(text).forEach { m ->
        val isMention = m.value[0] == '@'
        if (isMention && !mentionStarts(text, m.range.first)) return@forEach
        val value = if (isMention) m.value.trimEnd('.') else m.value
        append(text.substring(last, m.range.first))
        pushStringAnnotation(if (isMention) "MENTION" else "HASHTAG", if (isMention) value.drop(1).lowercase() else value)
        withStyle(SpanStyle(color = if (isMention) mentionColor else hashtagColor, fontWeight = FontWeight.Bold)) { append(value) }
        pop()
        last = m.range.first + value.length
    }
    append(text.substring(last))
}
