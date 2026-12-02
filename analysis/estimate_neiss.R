# Stratified hospital-cluster survey estimates with released case weights.
# Annual calculations only. No pooling or unsupported precision assumptions.
script <- sub("^--file=", "", grep("^--file=", commandArgs(), value=TRUE)[1])
work <- normalizePath(file.path(dirname(script), ".."), winslash="/")

suppressPackageStartupMessages(library(survey))
suppressPackageStartupMessages(library(jsonlite))
options(survey.lonely.psu="fail")
year <- as.integer(commandArgs(trailingOnly=TRUE)[1])
stopifnot(year %in% c(2022L,2023L,2024L))
config <- fromJSON(file.path(work,"analysis","config.json"))
domains <- read.csv(file.path(work,"build",paste0("neiss",year,"_psu_domains.csv")),check.names=FALSE)
result_dir <- file.path(work,"build")
dir.create(result_dir,showWarnings=FALSE,recursive=TRUE)

estimate_domain <- function(d) {
  stopifnot(!anyDuplicated(d[c("Stratum","PSU")]), all(table(d$Stratum)>1))
  # Contributions already contain the released case weights. Unit hospital
  # weights avoid applying those weights twice. Zero-domain PSUs are retained.
  design <- svydesign(ids=~PSU,strata=~Stratum,weights=~1,data=d,nest=TRUE)
  total <- svytotal(~weighted_total+weighted_known+weighted_admit,design)
  est <- unname(coef(total)); se <- unname(SE(total)); df <- degf(design)
  n <- sum(d$sample_n); nk <- sum(d$known_n); na <- sum(d$admit_n)
  cv <- if(est[1]>0) se[1]/est[1] else NA_real_
  count_reasons <- character()
  if(n<config$count_reliability$min_cases) count_reasons <- c(count_reasons,"sample_n<20")
  if(est[1]<config$count_reliability$min_estimate) count_reasons <- c(count_reasons,"estimate<1200")
  if(!is.finite(cv)||cv>config$count_reliability$max_cv) count_reasons <- c(count_reasons,"CV>0.33_or_undefined")
  p <- pse <- low <- high <- NA_real_
  if(est[2]>0) {
    ratio <- svyratio(~weighted_admit,~weighted_known,design)
    p <- unname(coef(ratio)); pse <- unname(SE(ratio))
    if(p>0 && p<1 && is.finite(pse)) {
      delta <- qt(.975,df)*pse/(p*(1-p))
      low <- plogis(qlogis(p)-delta); high <- plogis(qlogis(p)+delta)
    }
  }
  ratio_reasons <- character()
  if(nk<20) ratio_reasons <- c(ratio_reasons,"known_n<20")
  if(na<20) ratio_reasons <- c(ratio_reasons,"admit_n<20")
  if(nk-na<20) ratio_reasons <- c(ratio_reasons,"other_known_n<20")
  if(est[2]<1200 || !is.finite(se[2]/est[2]) || se[2]/est[2]>.33) ratio_reasons <- c(ratio_reasons,"unstable_denominator")
  if(!is.finite(pse/p) || pse/p>.33) ratio_reasons <- c(ratio_reasons,"ratio_RSE>0.33_or_undefined")
  if(!is.finite(low)||!is.finite(high)) ratio_reasons <- c(ratio_reasons,"CI_unavailable")
  cr <- length(count_reasons)==0; rr <- length(ratio_reasons)==0
  data.frame(Year=year,domain_id=d$domain_id[1],family=d$family[1],age_group=d$age_group[1],
             product_group=d$product_group[1],level=d$level[1],sample_n=n,
             estimate=est[1],se=se[1],cv=cv,ci_lower=max(0,est[1]-1.96*se[1]),ci_upper=est[1]+1.96*se[1],
             count_reliable=cr,count_flag=paste(count_reasons,collapse=";"),
             known_n=nk,admit_n=na,unknown_disposition_n=n-nk,known_estimate=est[2],known_se=se[2],admit_estimate=est[3],
             admit_share=p,admit_share_se=pse,admit_share_ci_lower=low,admit_share_ci_upper=high,
             ratio_reliable=rr,ratio_flag=paste(ratio_reasons,collapse=";"),
             display_estimate=if(cr) est[1] else NA_real_,display_admit_share=if(rr) p else NA_real_,
             survey_df=df,stringsAsFactors=FALSE)
}

results <- do.call(rbind,lapply(split(domains,domains$domain_id),estimate_domain))
rownames(results) <- NULL
write.csv(results,file.path(result_dir,paste0("neiss",year,"_estimates.csv")),row.names=FALSE,na="")

# Independent implementation check: build the survey from all case records,
# then compare direct totals/ratios with the hospital-contribution results.
cases <- read.csv(file.path(work,"data",paste0("neiss",year,"_analysis.csv")),check.names=FALSE)
full <- svydesign(ids=~PSU,strata=~Stratum,weights=~Weight,data=cases,nest=TRUE)
check_masks <- list(
  "overall|All ages|all|Head injuries"=cases$Head==1,
  "age|85+|all|Head injuries"=cases$Head==1 & cases$Age_Group=="85+",
  "product|All ages|soccer|Head injuries"=cases$Head==1 & bitwAnd(cases$Product_Group_Mask,bitwShiftL(1L,8L))!=0
)
direct_checks <- lapply(names(check_masks),function(id) {
  domain <- check_masks[[id]]
  full$variables$y <- as.integer(domain)
  full$variables$den <- as.integer(domain & cases$Disposition_Known==1)
  full$variables$num <- as.integer(domain & cases$Disposition_Known==1 & cases$Admit_Transfer==1)
  t <- svytotal(~y,full); r <- svyratio(~num,~den,full)
  expected <- results[results$domain_id==id,]
  observed <- c(unname(coef(t)),unname(SE(t)),unname(coef(r)),unname(SE(r)))
  reference <- c(expected$estimate,expected$se,expected$admit_share,expected$admit_share_se)
  stopifnot(isTRUE(all.equal(observed,reference,tolerance=1e-8,check.attributes=FALSE)))
  proportion <- svyciprop(~Admit_Transfer,subset(full,den==1),method="xlogit",df=degf(full))
  stopifnot(isTRUE(all.equal(as.numeric(confint(proportion)),
                            c(expected$admit_share_ci_lower,expected$admit_share_ci_upper),
                            tolerance=1e-8,check.attributes=FALSE)))
  data.frame(domain_id=id,direct_total=observed[1],direct_se=observed[2],direct_ratio=observed[3],direct_ratio_se=observed[4],xlogit_interval_passed=TRUE,passed=TRUE)
})
write.csv(do.call(rbind,direct_checks),file.path(work,"build",paste0("neiss",year,"_r_direct_checks.csv")),row.names=FALSE)
dir.create(file.path(work, "build"), showWarnings=FALSE)
writeLines(capture.output(sessionInfo()),file.path(work,"build",paste0("survey_session_",year,".txt")))
cat(year,nrow(results),"domain estimates; direct case-level checks passed.\n")
print(results[results$family=="overall",c("sample_n","estimate","se","cv","admit_share","admit_share_ci_lower","admit_share_ci_upper")],row.names=FALSE)
