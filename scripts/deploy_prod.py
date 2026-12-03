# Invoke netlify deploy via subprocess with explicit --dir and no TTY prompts
import subprocess, sys
r = subprocess.run(
    ['npx', 'netlify', 'deploy', '--prod', '--dir', '.', '--message', 'Sihatkah release'],
    capture_output=True, text=True, timeout=300, shell=True,
    env={**__import__('os').environ, 'CI': 'true'},
    cwd=r'C:\Users\HP\Downloads\hackathon\vitalens\dist',
)
print(r.stdout[-1500:])
print('STDERR:', r.stderr[-500:])
print('exit:', r.returncode)
