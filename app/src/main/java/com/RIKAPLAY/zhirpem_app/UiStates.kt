package com.RIKAPLAY.zhirpem_app

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** Круглая плашка с иконкой: общая для пустого состояния и ошибки (как на вебе) */
@Composable
private fun StateBadge(color: Color, content: @Composable () -> Unit) {
    Box(
        modifier = Modifier.size(64.dp).clip(CircleShape).background(color.copy(alpha = 0.12f)),
        contentAlignment = Alignment.Center
    ) { content() }
}

/** Единое пустое состояние: иконка Solar, заголовок, пояснение, необязательное действие */
@Composable
fun EmptyState(
    icon: String,
    title: String,
    modifier: Modifier = Modifier,
    text: String? = null,
    actionLabel: String? = null,
    onAction: (() -> Unit)? = null
) {
    val primary = MaterialTheme.colorScheme.primary
    val onBg = MaterialTheme.colorScheme.onBackground
    Column(
        modifier = modifier.padding(horizontal = 32.dp, vertical = 56.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        StateBadge(primary) { Icon(SolarIcons.get(icon), contentDescription = null, tint = primary, modifier = Modifier.size(30.dp)) }
        Spacer(Modifier.height(16.dp))
        Text(title, color = onBg, fontSize = 18.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center)
        if (text != null) {
            Spacer(Modifier.height(8.dp))
            Text(text, color = onBg.copy(alpha = 0.6f), fontSize = 14.sp, textAlign = TextAlign.Center)
        }
        if (actionLabel != null && onAction != null) {
            Spacer(Modifier.height(16.dp))
            FilledTonalButton(onClick = onAction, shape = RoundedCornerShape(16.dp)) { Text(actionLabel, fontWeight = FontWeight.Bold) }
        }
    }
}

/** Ошибка загрузки с кнопкой «Повторить» */
@Composable
fun ErrorState(text: String, onRetry: () -> Unit, modifier: Modifier = Modifier) {
    val error = MaterialTheme.colorScheme.error
    val onBg = MaterialTheme.colorScheme.onBackground
    Column(
        modifier = modifier.padding(horizontal = 32.dp, vertical = 56.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        StateBadge(error) { Icon(Icons.Default.Refresh, contentDescription = null, tint = error, modifier = Modifier.size(30.dp)) }
        Spacer(Modifier.height(16.dp))
        Text("Что-то пошло не так", color = onBg, fontSize = 18.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center)
        Spacer(Modifier.height(8.dp))
        Text(text, color = onBg.copy(alpha = 0.6f), fontSize = 14.sp, textAlign = TextAlign.Center)
        Spacer(Modifier.height(16.dp))
        FilledTonalButton(onClick = onRetry, shape = RoundedCornerShape(16.dp)) { Text("Повторить", fontWeight = FontWeight.Bold) }
    }
}

/** Скелетон списка (чаты, рейтинг, новости): аватар и две строки, общий shimmerBrush */
@Composable
fun ShimmerRowList(count: Int = 6, modifier: Modifier = Modifier, avatar: Dp = 48.dp) {
    val brush = shimmerBrush()
    Column(modifier) {
        repeat(count) {
            Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                if (avatar > 0.dp) {
                    Box(Modifier.size(avatar).clip(CircleShape).background(brush))
                    Spacer(Modifier.width(12.dp))
                }
                Column(Modifier.weight(1f)) {
                    Box(Modifier.fillMaxWidth(0.4f).height(16.dp).clip(RoundedCornerShape(8.dp)).background(brush))
                    Spacer(Modifier.height(8.dp))
                    Box(Modifier.fillMaxWidth(0.75f).height(12.dp).clip(RoundedCornerShape(8.dp)).background(brush))
                }
            }
        }
    }
}
