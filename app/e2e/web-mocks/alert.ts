// E2E 웹 빌드 전용 Alert. react-native-web 의 Alert.alert 는 아무것도 하지 않아서,
// 버튼을 누를 수 있는 DOM 대화상자(role=alertdialog)로 그린다.
type Button = { text?: string; onPress?: () => void; style?: 'default' | 'cancel' | 'destructive' };

export default class Alert {
  static alert(title: string, message?: string, buttons?: Button[]) {
    const list: Button[] = buttons?.length ? buttons : [{ text: '확인' }];
    const root = document.createElement('div');
    root.setAttribute('role', 'alertdialog');
    root.setAttribute('aria-label', title);
    root.style.cssText =
      'position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.5)';
    const box = document.createElement('div');
    box.style.cssText = 'background:#222;color:#fff;padding:16px;border-radius:12px;min-width:260px;font-family:sans-serif';
    const h = document.createElement('h2');
    h.textContent = title;
    box.appendChild(h);
    if (message) {
      const p = document.createElement('p');
      p.textContent = message;
      box.appendChild(p);
    }
    for (const b of list) {
      const btn = document.createElement('button');
      btn.textContent = b.text ?? '확인';
      btn.style.cssText = 'display:block;margin-top:8px;width:100%;padding:8px';
      btn.onclick = () => {
        root.remove();
        b.onPress?.();
      };
      box.appendChild(btn);
    }
    root.appendChild(box);
    document.body.appendChild(root);
  }
}
