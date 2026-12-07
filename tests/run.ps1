# 旅宴ゲームのテストページを Edge のヘッドレスモードで開いて、合否を出す。
# 使い方: powershell -NoProfile -File tests/run.ps1 jinsei-rules jinsei-sync
#         powershell -NoProfile -File tests/run.ps1 jinsei-sim
# Budget はヘッドレスの「仮想時間」の上限。暗号・圧縮の待ちの間にも仮想時間が進むので大きめにしてある
# （ページが終われば、実時間は数秒で返る）。
# 合否はページの <title>（PASS n/n か FAIL k/n）で判定する。どれか PASS でなければ終了コード 1。
[CmdletBinding(PositionalBinding = $false)]
param(
  [int]$Budget = 600000,
  [Parameter(ValueFromRemainingArguments = $true)][string[]]$Pages = @('jinsei-rules')
)

$ErrorActionPreference = 'Stop'
$edge = @(
  (Join-Path ${env:ProgramFiles(x86)} 'Microsoft\Edge\Application\msedge.exe'),
  (Join-Path $env:ProgramFiles 'Microsoft\Edge\Application\msedge.exe')
) | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $edge) { Write-Output 'Edge が見つからない'; exit 2 }

$testsDir = $PSScriptRoot
$tmp = Join-Path ([System.IO.Path]::GetTempPath()) ('tabi-tests-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Force $tmp | Out-Null
$allPass = $true

try {
  foreach ($page in $Pages) {
    $file = Join-Path $testsDir ($page + '.html')
    if (-not (Test-Path $file)) { Write-Output "${page}: ページがない"; $allPass = $false; continue }
    $url = 'file:///' + ((Resolve-Path $file).Path -replace '\\', '/')
    $outFile = Join-Path $tmp ($page + '.html')
    $errFile = Join-Path $tmp ($page + '.err')
    $edgeArgs = @('--headless=new', '--disable-gpu', '--no-first-run', ('--user-data-dir=' + (Join-Path $tmp 'profile')),
      ('--virtual-time-budget=' + $Budget), '--dump-dom', $url)
    Start-Process -FilePath $edge -ArgumentList $edgeArgs -NoNewWindow -Wait -RedirectStandardOutput $outFile -RedirectStandardError $errFile | Out-Null
    $dom = [System.IO.File]::ReadAllText($outFile, [System.Text.Encoding]::UTF8)
    $title = if ($dom -match '<title>([^<]*)</title>') { $Matches[1] } else { '(title なし)' }
    Write-Output "${page}: $title"
    if (-not $title.StartsWith('PASS')) {
      $allPass = $false
      if ($dom -match '(?s)<pre id="out">(.*?)</pre>') {
        $text = [System.Net.WebUtility]::HtmlDecode($Matches[1])
        $text -split "`n" | Where-Object { $_ -like 'FAIL*' } | ForEach-Object { Write-Output ('  ' + $_) }
      }
    }
  }
} finally {
  Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
}
if ($allPass) { exit 0 } else { exit 1 }
