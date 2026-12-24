#Requires -Version 5.1
<#
.SYNOPSIS
  One-time AWS + GitHub setup for the civtransport site deployment.

  Steps performed (all via the AWS and GitHub CLIs):
    1. Deploy infra/hosting.yaml  -> S3 bucket, CloudFront, ACM cert, DNS records
    2. Ensure the GitHub OIDC identity provider exists in the AWS account
    3. Create/update an IAM role that GitHub Actions assumes to deploy
       (scoped: sync the site bucket + invalidate the site distribution only)
    4. Set the repo secret AWS_DEPLOY_ROLE_ARN and the variables
       S3_BUCKET / CLOUDFRONT_DISTRIBUTION_ID via `gh`

.EXAMPLE
  aws login   # session must be valid first
  .\setup.ps1
#>
[CmdletBinding()]
param(
  [string]$StackName    = 'civtransport-site',
  [string]$DomainName   = 'civtransport.farcestudios.com',
  [string]$HostedZoneId = 'Z2GKA5VKBXI24T',
  # CloudFront requires ACM certs in us-east-1 - do not change this.
  [string]$Region       = 'us-east-1',
  [string]$GitHubRepo   = 'furg0998/civtransport',
  [string]$RoleName     = 'github-civtransport-deploy'
)

$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

# ---------------------------------------------------------------- sanity
$account = aws sts get-caller-identity --query Account --output text 2>$null
if ($LASTEXITCODE -ne 0 -or -not $account) {
  throw "AWS credentials not configured or expired. Run 'aws login' first."
}
Write-Host "AWS account: $account"

# ------------------------------------------------- 1. hosting stack
Write-Host "`n==> Deploying hosting stack '$StackName' to $Region ..."
aws cloudformation deploy `
  --template-file hosting.yaml `
  --stack-name $StackName `
  --region $Region `
  --parameter-overrides DomainName=$DomainName HostedZoneId=$HostedZoneId
if ($LASTEXITCODE -ne 0) { throw "cloudformation deploy failed" }

$outputs = aws cloudformation describe-stacks --stack-name $StackName --region $Region `
  --query 'Stacks[0].Outputs' --output json | ConvertFrom-Json
function Out($key) { ($outputs | Where-Object OutputKey -eq $key).OutputValue }
$bucket    = Out 'SiteBucketName'
$bucketArn = Out 'SiteBucketArn'
$distroId  = Out 'DistributionId'
$siteUrl   = Out 'SiteUrl'
Write-Host "    bucket=$bucket  distribution=$distroId  url=$siteUrl"

# --------------------------------------- 2. GitHub OIDC provider (once/account)
$oidcArn = "arn:aws:iam::${account}:oidc-provider/token.actions.githubusercontent.com"
$existing = aws iam list-open-id-connect-providers `
  --query "OpenIDConnectProviderList[?Arn=='$oidcArn'].Arn" --output text
if (-not $existing) {
  Write-Host "`n==> Creating GitHub OIDC provider ..."
  aws iam create-open-id-connect-provider `
    --url https://token.actions.githubusercontent.com `
    --client-id-list sts.amazonaws.com | Out-Null
} else {
  Write-Host "`n==> GitHub OIDC provider already exists"
}

# ------------------------------------------------- 3. deploy role
# GitHub issues sub claims qualified with immutable IDs, e.g.
#   repo:furg0998@5858379/civtransport@1503924377:ref:refs/heads/main
# Match on the IDs so repo/owner renames can't break (or spoof) the trust.
$repoInfo  = Invoke-RestMethod "https://api.github.com/repos/$GitHubRepo"
$subPattern = "repo:*@$($repoInfo.owner.id)/*@$($repoInfo.id):*"

$trust = @{
  Version   = '2012-10-17'
  Statement = @(
    @{
      Effect    = 'Allow'
      Principal = @{ Federated = $oidcArn }
      Action    = 'sts:AssumeRoleWithWebIdentity'
      Condition = @{
        StringEquals = @{ 'token.actions.githubusercontent.com:aud' = 'sts.amazonaws.com' }
        # Any ref in this repo may assume the role (main pushes + manual runs
        # on other branches). Tighten to "$subPattern-prefix:ref:refs/heads/main"
        # if you only want main.
        StringLike   = @{ 'token.actions.githubusercontent.com:sub' = $subPattern }
      }
    }
  )
} | ConvertTo-Json -Depth 8
# ASCII encoding: PS5.1 utf8 adds a BOM, which aws cli file:// rejects
$trust | Out-File .oidc-trust.json -Encoding ascii

$policy = @{
  Version   = '2012-10-17'
  Statement = @(
    @{ Effect = 'Allow'; Action = 's3:ListBucket';  Resource = $bucketArn },
    @{ Effect = 'Allow'; Action = @('s3:GetObject','s3:PutObject','s3:DeleteObject')
       Resource = "$bucketArn/*" },
    @{ Effect = 'Allow'; Action = 'cloudfront:CreateInvalidation'
       Resource = "arn:aws:cloudfront::${account}:distribution/$distroId" }
  )
} | ConvertTo-Json -Depth 8
$policy | Out-File .deploy-policy.json -Encoding ascii

$roleExists = aws iam list-roles `
  --query "Roles[?RoleName=='$RoleName'].Arn" --output text
if (-not $roleExists) {
  Write-Host "`n==> Creating role $RoleName ..."
  aws iam create-role --role-name $RoleName `
    --assume-role-policy-document file://.oidc-trust.json | Out-Null
} else {
  Write-Host "`n==> Role $RoleName exists - updating trust + policy"
  aws iam update-assume-role-policy --role-name $RoleName `
    --policy-document file://.oidc-trust.json
}
aws iam put-role-policy --role-name $RoleName --policy-name deploy `
  --policy-document file://.deploy-policy.json
$roleArn = aws iam get-role --role-name $RoleName --query 'Role.Arn' --output text
Remove-Item .oidc-trust.json, .deploy-policy.json
if (-not $roleArn) { throw "Role $RoleName was not created" }
Write-Host "    role=$roleArn"

# --------------------------------------- 4. GitHub secrets / variables
if (Get-Command gh -ErrorAction SilentlyContinue) {
  Write-Host "`n==> Setting GitHub secret + variables on $GitHubRepo ..."
  gh secret   set AWS_DEPLOY_ROLE_ARN          --body $roleArn --repo $GitHubRepo
  gh variable set S3_BUCKET                  --body $bucket  --repo $GitHubRepo
  gh variable set CLOUDFRONT_DISTRIBUTION_ID --body $distroId --repo $GitHubRepo
} else {
  Write-Host "`n!! gh CLI not found - run these manually:"
  Write-Host "  gh secret   set AWS_DEPLOY_ROLE_ARN          --body '$roleArn' --repo $GitHubRepo"
  Write-Host "  gh variable set S3_BUCKET                  --body '$bucket' --repo $GitHubRepo"
  Write-Host "  gh variable set CLOUDFRONT_DISTRIBUTION_ID --body '$distroId' --repo $GitHubRepo"
}

Write-Host "`nDone. Site will be at $siteUrl"
Write-Host "Push to main (or Actions -> 'Deploy site' -> Run workflow on a branch) to deploy."
