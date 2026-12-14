"""설정 탭 소분류(5개) 도우미: 설정 카드 안의 요소를 다루기 전에 그 카드의 소분류 탭을 연다.
예전 테스트는 설정 카드가 한 화면에 모두 보인다고 가정하므로, page의 fill/click 등을 감싸 자동으로 소분류를 연다."""
REVEAL = """sel=>{try{if(document.body.dataset.page!=='setup')return;const el=document.querySelector(sel);if(!el)return;const c=el.closest('[data-scard]');
  if(c&&c.hidden&&c.dataset.grp){const b=document.querySelector('[data-sgrp="'+c.dataset.grp+'"]');if(b)b.click()}}catch(e){}}"""

def open_group_for(p, sel):
    try:
        p.evaluate(REVEAL, sel)
    except Exception:
        pass

def autoreveal(p):
    for name in ('fill', 'click', 'select_option', 'check', 'uncheck', 'input_value', 'is_checked', 'type', 'press', 'focus', 'dispatch_event', 'hover', 'set_input_files'):
        orig = getattr(p, name)
        def wrapped(selector, *a, _orig=orig, **k):
            if isinstance(selector, str): open_group_for(p, selector)
            return _orig(selector, *a, **k)
        setattr(p, name, wrapped)
    return p
