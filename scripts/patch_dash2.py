# Dashboard: Quick Actions — add "Scan Health Device" (opens global sheet at
# device-select step) + wire RecordingContext to accept an initial step.
# Also the Health Measurements profile link -> /dashboard device shortcut.
p = 'src/components/RecordBottomSheet.tsx'
src = open(p, encoding='utf-8').read()
# Accept initialStep prop
old = "export default function RecordBottomSheet({\n  open,\n  onClose,\n  onSave,\n  editRecord,"
import re
m = re.search(r"export default function RecordBottomSheet\(\{([^}]*)\}", src)
assert m, 'props destructure not found'
props = m.group(1)
if 'initialStep' not in props:
    src = src.replace(m.group(0), m.group(0).replace('  onClose,', '  onClose,\n  initialStep,'))
# State init: use initialStep when sheet opens
old2 = "  const [step, setStep] = useState<SheetStep>('options')"
assert old2 in src
src = src.replace(old2, "  const [step, setStep] = useState<SheetStep>(initialStep ?? 'options')")
open(p, 'w', encoding='utf-8').write(src)
print('sheet initialStep added')
