/** Number boxes take only numbers. A letter typed by mistake never shows. Pasting still works, and the box cleans it. */
document.addEventListener('beforeinput', (e) => { if (e.data && !e.isComposing && e.inputType !== 'insertFromPaste' && e.target.classList?.contains('ant-input-number-input') && /[^\d.,-]/.test(e.data)) e.preventDefault(); }, true);
