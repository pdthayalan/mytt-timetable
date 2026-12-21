$ttNode = Get-Command node.exe -ErrorAction SilentlyContinue
if ($ttNode) {
    $ttNodePath = $ttNode.Source
} else {
    $ttNodePath = Join-Path $env:LOCALAPPDATA 'DsReaTools\node-v24.22.3-win-x64\node.exe'
}
if (-not (Test-Path -LiteralPath $ttNodePath)) {
    Start-Process (Join-Path $PSScriptRoot 'dist\index.html')
    exit
}
Write-Host 'Open http://127.0.0.1:4173 in your browser. Press Ctrl+C to stop my TT.'
& $ttNodePath (Join-Path $PSScriptRoot 'server.cjs')
