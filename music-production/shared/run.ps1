# Run a local production script in the shared CPython 3.11 environment.
$ErrorActionPreference = 'Stop'
$previous = $env:PYTHONPATH
try {
    $root = if ($env:MW_INSTRUMENTS) { $env:MW_INSTRUMENTS } else { 'D:\Dev\Song Development\Mythweaver' }
    $env:PYTHONPATH = "$PSScriptRoot;$root\python311;$previous"
    & py -3.11 -B @args
    if ($LASTEXITCODE) { throw "Renderer exited with $LASTEXITCODE" }
} finally {
    $env:PYTHONPATH = $previous
}
