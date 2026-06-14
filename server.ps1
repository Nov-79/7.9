$port = 9527
$root = "D:\HuaweiMoveData\Users\韩晓宇\Desktop\trae\shuzi"
$listener = New-Object System.Net.HttpListener

# Try to listen on all hostnames (requires admin)
try {
  $listener.Prefixes.Add("http://+:$port/")
  Write-Host "Listening on http://localhost:$port and http://sentinelai.com:$port" -ForegroundColor Green
} catch {
  $listener.Prefixes.Add("http://localhost:$port/")
  Write-Host "Listening on http://localhost:$port (run setup-domain.bat as admin for .com domain)" -ForegroundColor Yellow
}

$listener.Start()

while ($listener.IsListening) {
  $ctx = $listener.GetContext()
  $req = $ctx.Request
  $res = $ctx.Response
  $localPath = $req.Url.LocalPath
  if ($localPath -eq "/") { $localPath = "/index.html" }
  $filePath = $root + $localPath.Replace("/", "\")
  
  if (Test-Path $filePath -PathType Leaf) {
    $ext = [System.IO.Path]::GetExtension($filePath).ToLower()
    $mime = switch ($ext) {
      ".html" { "text/html; charset=utf-8" }
      ".css" { "text/css; charset=utf-8" }
      ".js" { "application/javascript; charset=utf-8" }
      ".json" { "application/json" }
      default { "application/octet-stream" }
    }
    $res.ContentType = $mime
    $bytes = [System.IO.File]::ReadAllBytes($filePath)
    $res.OutputStream.Write($bytes, 0, $bytes.Length)
  } else {
    $res.StatusCode = 404
  }
  $res.Close()
}
