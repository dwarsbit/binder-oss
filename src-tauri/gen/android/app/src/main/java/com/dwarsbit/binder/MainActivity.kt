package com.dwarsbit.binder

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.OpenableColumns
import androidx.activity.enableEdgeToEdge
import java.io.File

/**
 * Binder's window. What another app shares with Binder (a link, text, a PDF or an EPUB) comes
 * in as a send intent; it is turned into the app's own address, which the deep-link plugin hands
 * to the app (src/share.rs): `com.dwarsbit.binder:/share?text=…`, or `?file=…&type=…` for a file
 * copied into the cache folder's `shared/`.
 */
class MainActivity : TauriActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    intent = asShareLink(intent)
    super.onCreate(savedInstanceState)
  }

  override fun onNewIntent(intent: Intent) {
    val link = asShareLink(intent) ?: intent
    setIntent(link)
    super.onNewIntent(link)
  }

  private fun asShareLink(intent: Intent?): Intent? {
    if (intent == null || intent.action != Intent.ACTION_SEND) return intent
    val query = Uri.Builder()
    val stream = streamOf(intent)
    if (stream != null) {
      val name = copyShared(stream) ?: return intent
      query.appendQueryParameter("file", name)
      query.appendQueryParameter("type", contentResolver.getType(stream) ?: intent.type ?: "")
    } else {
      val text = intent.getStringExtra(Intent.EXTRA_TEXT)?.trim().orEmpty()
      if (text.isEmpty()) return intent
      val subject = intent.getStringExtra(Intent.EXTRA_SUBJECT)?.trim().orEmpty()
      query.appendQueryParameter(
        "text",
        if (subject.isNotEmpty() && !text.contains(subject)) "$subject\n$text" else text,
      )
    }
    val address = "com.dwarsbit.binder:/share?" + query.build().encodedQuery
    return Intent(Intent.ACTION_VIEW, Uri.parse(address))
  }

  @Suppress("DEPRECATION")
  private fun streamOf(intent: Intent): Uri? =
    if (Build.VERSION.SDK_INT >= 33) {
      intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
    } else {
      intent.getParcelableExtra(Intent.EXTRA_STREAM) as? Uri
    }

  /** Copies a shared file into the cache folder; its bare name, or null when it can't be read. */
  private fun copyShared(uri: Uri): String? {
    return try {
      val dir = File(cacheDir, "shared").apply { mkdirs() }
      // Only the latest share waits: older copies go.
      dir.listFiles()?.forEach { it.delete() }
      val name = (displayNameOf(uri) ?: "shared")
        .replace(Regex("[/\\\\\u0000]"), "_")
        .take(120)
        .ifEmpty { "shared" }
      val input = contentResolver.openInputStream(uri) ?: return null
      input.use { File(dir, name).outputStream().use { output -> it.copyTo(output) } }
      name
    } catch (_: Exception) {
      null
    }
  }

  private fun displayNameOf(uri: Uri): String? =
    contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use {
      if (it.moveToFirst()) it.getString(0) else null
    }
}
