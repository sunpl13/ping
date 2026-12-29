package app.pingnear.quickaction

import android.app.Activity
import android.content.Intent
import android.os.Bundle

/**
 * 정적 바로가기 → 기존 task를 지우지 않고 MainActivity로 딥링크를 넘긴다(AndroidManifest.xml 설명 참고).
 * 이 화면은 자기 task(taskAffinity="")에서 떠서 그 task만 지워진다. 넘긴 뒤 바로 닫는다.
 */
class QuickAddActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    val data = intent?.data
    if (data != null && data.scheme == "ping") {
      val forward = Intent(Intent.ACTION_VIEW, data).apply {
        setPackage(packageName)
        // MainActivity는 singleTask: 앱 task가 있으면 그 task를 앞으로 가져와 onNewIntent로 딥링크를 받는다.
        // 없으면 새 task로 켜지고 첫 URL로 받는다.
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      try {
        startActivity(forward)
      } catch (_: Exception) {
        // 받을 화면이 없으면 아무것도 하지 않는다
      }
    }
    finish()
  }
}
