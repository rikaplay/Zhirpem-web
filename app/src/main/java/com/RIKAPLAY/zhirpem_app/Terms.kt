package com.RIKAPLAY.zhirpem_app

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** Пользовательское соглашение. Меняете текст — увеличьте TERMS_VERSION. */
const val TERMS_VERSION = 1
const val TERMS_DATE = "19.12.2026"

data class TermsSection(val title: String, val body: List<String>)

val TERMS_SECTIONS = listOf(
    TermsSection("1. Общие положения", listOf(
        "Регистрируясь или пользуясь «Жирпемом» (веб, Android, iOS), вы принимаете это соглашение. Если не согласны, не пользуйтесь приложением."
    )),
    TermsSection("2. Прозрачность: что видит администратор", listOf(
        "Переписки. Личные сообщения хранятся в базе данных без сквозного шифрования. У администратора есть технический доступ к базе, и он может их видеть. Администратор не читает переписки и не просматривает их из любопытства. Исключение: жалоба, расследование нарушения или требование закона.",
        "Пароли. Технически администратор может видеть данные входа, включая пароли. Он не просматривает и не использует их. Не используйте в «Жирпеме» пароль, который вы применяете на других сайтах.",
        "Другие данные. Профиль, посты, истории, реакции, статус «в сети» и платформа входа тоже хранятся в базе (Firebase) и технически доступны администратору.",
        "Сервисы третьих лиц. Данные обрабатываются Firebase/Google, Vercel и Cloudinary. Их правила действуют отдельно.",
        "Звонки. Звонки идут напрямую между устройствами (WebRTC). Ваш IP-адрес виден собеседнику и STUN-серверам Google. Администратор звонки не прослушивает.",
        "Гарантий безопасности нет. Приложение делает независимый разработчик. Взлом, утечка и потеря данных возможны. Не отправляйте через приложение паспорта, банковские карты и другую критичную информацию."
    )),
    TermsSection("3. Ваш контент и ответственность", listOf(
        "Всё, что вы публикуете (посты, истории, сообщения, фото, видео, «О себе», ссылки), — ваша личная ответственность.",
        "Администратор не проверяет контент заранее и не отвечает за посты и сообщения пользователей.",
        "Запрещено публиковать: незаконный контент, угрозы, травлю, чужие личные данные, порнографию, спам, вредоносные ссылки.",
        "Вы подтверждаете, что у вас есть права на загружаемый контент."
    )),
    TermsSection("4. Модерация", listOf(
        "Администратор может удалять контент, снижать репутацию, ограничивать или блокировать аккаунты без предупреждения за нарушения. Репутация и рамки аватарки — внутренние элементы приложения, не имущество и не имеют денежной ценности."
    )),
    TermsSection("5. Аккаунт", listOf(
        "Вы отвечаете за сохранность своего аккаунта и действия в нём. Включайте 2FA и храните резервный код. Возраст пользователя: 13+."
    )),
    TermsSection("6. Ограничение ответственности", listOf(
        "Приложение предоставляется «как есть». Администратор не отвечает за сбои, потерю данных, недоступность сервиса и действия других пользователей."
    )),
    TermsSection("7. Удаление данных", listOf(
        "Вы можете запросить удаление аккаунта и данных у администратора. Копии в резервных сохранениях могут храниться ограниченное время."
    )),
    TermsSection("8. Изменения", listOf(
        "Соглашение может меняться. Продолжая пользоваться приложением после изменений, вы принимаете новую редакцию."
    ))
)

@Composable
fun TermsDialog(onDismiss: () -> Unit) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Соглашение") },
        text = {
            Column(Modifier.heightIn(max = 420.dp).verticalScroll(rememberScrollState())) {
                Text("Редакция от $TERMS_DATE", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                TERMS_SECTIONS.forEach { s ->
                    Spacer(Modifier.height(12.dp))
                    Text(s.title, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                    s.body.forEach { p ->
                        Spacer(Modifier.height(6.dp))
                        Text(p, fontSize = 14.sp, lineHeight = 20.sp)
                    }
                }
            }
        },
        confirmButton = { TextButton(onClick = onDismiss) { Text("Закрыть") } }
    )
}
