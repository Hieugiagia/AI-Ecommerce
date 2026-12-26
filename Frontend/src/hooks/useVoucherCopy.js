import { useEffect, useRef, useState } from 'react';

export async function copyCode(code, browser = window) {
  try {
    await browser.navigator.clipboard.writeText(code);
    return true;
  } catch {
    browser.prompt('Trình duyệt không cho phép sao chép tự động. Hãy sao chép mã này:', code);
    return false;
  }
}

export function useVoucherCopy() {
  const [copiedCode, setCopiedCode] = useState(null);
  const request = useRef(0);

  useEffect(() => {
    if (!copiedCode) return;
    const timer = setTimeout(() => setCopiedCode(null), 2500);
    return () => clearTimeout(timer);
  }, [copiedCode]);

  async function copy(code) {
    const id = ++request.current;
    setCopiedCode(null);
    if (await copyCode(code) && id === request.current) setCopiedCode(code);
  }

  return { copiedCode, copy };
}
