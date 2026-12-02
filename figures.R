# Rebuild the private website's print and screen editions from its two public CSV files.
script <- sub("^--file=", "", grep("^--file=", commandArgs(), value=TRUE)[1])
root <- dirname(normalizePath(script))
out <- file.path(root, "assets")
d <- read.csv(file.path(root,"data","neiss_public.csv"), stringsAsFactors=FALSE)
m <- read.csv(file.path(root,"data","age_context_public.csv"), stringsAsFactors=FALSE)
z <- subset(d, Year==2024)
ages <- c("0-4","5-11","12-17","18-24","25-44","45-54","55-64","65-74","75-84","85+")
labels <- c(floors_stairs="Floors, stairs & ramps",beds="Beds & bedrails",seating="Chairs & sofas",tables="Tables",
  cycles="Cycles",boards_scooters="Skateboards & scooters",football="Football",basketball="Basketball",
  soccer="Soccer",playground="Playground",trampolines="Trampolines",exercise="Exercise equipment")
light <- list(bg="#F7F4EF",fg="#252822",mut="#545B53",rule="#D3CEC4",shade="#ECE6DC",rust="#9B422B",
              sage="#456653",band="#D8B397",field="#F1DECE",missing="#D6D5CF")
dark <- list(bg="#161A1D",fg="#ECE7DF",mut="#C2C4B9",rule="#42494A",shade="#22292A",rust="#F0A382",
             sage="#A5C5AC",band="#815A49",field="#372C2A",missing="#343B3E")
# Layout is in design units, measured from the upper-left. All data marks below use explicit scales.
txt <- function(x,y,label,size=13,color=p$fg,bold=FALSE,align=0,family="sans")
  text(x,y,label,adj=c(align,.5),cex=size/12,col=color,font=if(bold) 2 else 1,family=family)
line <- function(x,y,X,Y,color=p$rule,width=1) segments(x,y,X,Y,col=color,lwd=width,lend="butt")
boxfill <- function(x,y,X,Y,color) rect(x,y,X,Y,col=color,border=NA)
dot <- function(x,y,color,size=1) points(x,y,pch=21,bg=color,col=p$bg,lwd=1.1,cex=size)
scale_to <- function(v,domain,range) range[1]+diff(range)*(v-domain[1])/diff(domain)
header <- function(title,sub) {
  txt(16,27,title,23,bold=TRUE)
  txt(16,58,sub,13,p$mut)
  line(16,79,704,79)
}
foot <- function(y,source){line(16,y-15,704,y-15);txt(16,y,source,11,p$mut)}
interval <- function(x,lo,hi,y,color){
  line(lo,y,hi,y,color,2.6);line(lo,y-4,lo,y+4,color);line(hi,y-4,hi,y+4,color);dot(x,y,color,.95)
}

annual <- function(){
  a <- subset(d,family=="overall"); a <- a[order(a$Year),]
  stopifnot(identical(a$Year,2022:2024))
  header("Annual head-injury visits","U.S. emergency departments  /  Estimated visits, millions")
  sx <- function(v) scale_to(v,c(1.5,3.5)*1e6,c(249,687))
  for(i in 1:3){
    y <- 137+(i-1)*90
    accent <- if(i==3) p$rust else p$sage
    if(i==3) boxfill(8,y-36,712,y+40,if(is_dark) "#252222" else "#F2EAE2")
    txt(18,y-15,a$Year[i],14,accent,TRUE)
    txt(18,y+14,sprintf("%.2f million",a$estimate[i]/1e6),23,bold=TRUE)
    left <- sx(a$ci_lower[i]); right <- sx(a$ci_upper[i])
    line(249,y,687,y,p$rule)
    # A single whisker carries the interval without a second filled stripe.
    interval(sx(a$estimate[i]),left,right,y,accent)
    dot(sx(a$estimate[i]),y,accent,1.65)
    txt(left,y+20,sprintf("%.2f",a$ci_lower[i]/1e6),12,p$mut,align=.5)
    txt(right,y+20,sprintf("%.2f",a$ci_upper[i]/1e6),12,p$mut,align=.5)
  }
  for(t in seq(1.5,3.5,.5)){x<-sx(t*1e6);line(x,363,x,369);txt(x,383,sprintf("%.1f",t),12,p$mut,align=.5)}
  txt(17,417,"Dots show survey estimates. Ranges show 95% confidence intervals.",13)
  foot(455,"CPSC NEISS, 2022-2024. Annual comparisons are descriptive.")
}

heat <- function(){
  header("Age and product context","2024  /  Estimated visits per 100,000 residents")
  h <- subset(z,family=="age_product" & age_group %in% ages & product_group %in% names(labels))
  stopifnot(nrow(h)==120,!anyDuplicated(h[c("age_group","product_group")]))
  breaks <- c(0,10,30,100,300,1000)
  shades <- if(is_dark) c("#23352E","#3D5549","#597765","#7C9A84","#A5BFA5","#D7E8CE") else c("#E7EFE3","#C4D7BD","#9BB998","#748F76","#4F6B57","#2D4639")
  fill <- function(v) shades[findInterval(v,breaks)]
  x <- seq(236,682,length.out=10); y <- 144+seq(0,by=27,length.out=12)
  txt(mean(x),95,"Age group (years)",14,p$fg,TRUE,align=.5)
  for(j in seq_along(ages))txt(x[j],118,ages[j],12,p$mut,align=.5)
  for(i in seq_along(labels)){
    txt(16,y[i],labels[i],13)
    rows <- h[h$product_group==names(labels)[i],]; v <- rows$visit_rate[match(ages,rows$age_group)]
    for(j in seq_along(v)){
      missing <- !is.finite(v[j])
      boxfill(x[j]-23,y[i]-12,x[j]+23,y[i]+12,if(missing)p$missing else fill(v[j]))
      if(missing) txt(x[j],y[i],"-",13,p$mut,align=.5)
    }
  }
  txt(16,476,"Estimated visits per 100,000 residents",14,bold=TRUE)
  bins <- c("<10","10-<30","30-<100","100-<300","300-<1,000","1,000+")
  for(i in seq_along(shades)){
    left <- 16+(i-1)*115
    boxfill(left,492,left+107,506,shades[i])
    txt(left+53,520,bins[i],12,p$mut,align=.5)
  }
  txt(16,542,"A dash marks a withheld estimate. Product contexts can overlap.",13)
  foot(580,"CPSC NEISS and U.S. Census Bureau, vintage 2025. Columns show age in years.")
}

care <- function(){
  a <- subset(z,family=="product" & product_group %in% names(labels) & is.finite(estimate) & is.finite(admit_share))
  a <- a[order(-a$estimate),]; stopifnot(nrow(a)==11,!"trampolines" %in% a$product_group)
  header("Visit counts and care outcomes","2024  /  Named product contexts with reliable estimates for both measures")
  txt(195,107,"Estimated visits",15,bold=TRUE);txt(469,107,"Admitted or transferred",15,bold=TRUE)
  xx <- function(v) scale_to(v,c(0,1.2e6),c(195,421))
  rr <- function(v) scale_to(v,c(0,.30),c(469,687))
  for(t in c(0,.6e6,1.2e6)) txt(xx(t),138,c("0","600k","1.2m")[match(t,c(0,.6e6,1.2e6))],11,p$mut,align=.5)
  for(t in c(0,.10,.20,.30)) txt(rr(t),138,paste0(t*100,"%"),11,p$mut,align=.5)
  for(i in seq_len(nrow(a))){
    y<-170+(i-1)*31
    if(i==1) boxfill(8,y-15,710,y+15,p$field)
    txt(16,y,labels[a$product_group[i]],12.4,bold=i==1)
    line(195,y,421,y);line(469,y,693,y)
    interval(xx(a$estimate[i]),xx(a$ci_lower[i]),xx(a$ci_upper[i]),y,p$rust)
    interval(rr(a$admit_share[i]),rr(a$admit_share_ci_lower[i]),rr(a$admit_share_ci_upper[i]),y,p$sage)
  }
  txt(16,518,"Whiskers show 95% intervals. Percentages use visits with known dispositions.",12.5)
  foot(557,"CPSC NEISS. Trampoline percentage withheld. Observation is a separate outcome.")
}

diagnosis <- function(){
  a<-subset(z,family=="diagnosis" & age_group=="All ages" & product_group=="all" & is.finite(estimate))
  a<-a[order(-a$estimate),];stopifnot(nrow(a)==7)
  header("Recorded head diagnoses","2024  /  Estimated visits by first-listed head diagnosis")
  sx<-function(v) scale_to(v,c(0,2.25e6),c(194,594))
  for(t in 0:4*.5e6){x<-sx(t);line(x,116,x,418);txt(x,100,sprintf("%.1fm",t/1e6),11,p$mut,align=.5)}
  for(i in seq_len(nrow(a))){
    y<-139+(i-1)*44
    txt(16,y,a$level[i],12.8,bold=i==1)
    boxfill(sx(0),y-8,sx(a$estimate[i]),y+8,if(i==1)p$rust else p$sage)
    lo<-sx(a$ci_lower[i]); mid<-sx(a$estimate[i]); hi<-sx(a$ci_upper[i])
    # Reverse the whisker ink where its background changes at the end of the bar.
    line(lo,y,mid,y,p$bg,1.8); line(mid,y,hi,y,p$fg,1.8)
    line(lo,y-5,lo,y+5,p$bg,1.8); line(hi,y-5,hi,y+5,p$fg,1.8)
    val<-if(a$estimate[i]>=1e6)sprintf("%.2fm",a$estimate[i]/1e6) else sprintf("%.0fk",a$estimate[i]/1000)
    txt(699,y,val,15,bold=TRUE,align=1)
  }
  txt(16,444,"Bars show visit estimates. Whiskers show 95% confidence intervals.",13)
  foot(482,"CPSC NEISS. Code 62 can include visits without a specific recorded diagnosis.")
}

profiles <- function(){
  a<-subset(m,Year==2024);a<-a[match(ages,a$age_group),];stopifnot(all(a$age_group==ages))
  header("Two age profiles","2024  /  Rates per 100,000 residents, on separate vertical scales")
  sx<-seq(78,673,length.out=10)
  panel <- function(top,label,val,lo,hi,maximum,color,ticks,digits){
    txt(16,top,label,16,color,TRUE)
    sy<-function(v) scale_to(v,c(0,maximum),c(top+146,top+31))
    for(t in ticks){line(73,sy(t),688,sy(t));txt(61,sy(t),format(t,big.mark=","),11,p$mut,align=1)}
    lines(sx,sy(val),col=color,lwd=2)
    for(i in seq_along(sx)){
      line(sx[i],sy(lo[i]),sx[i],sy(hi[i]),color,1.5)
      line(sx[i]-4,sy(lo[i]),sx[i]+4,sy(lo[i]),color)
      line(sx[i]-4,sy(hi[i]),sx[i]+4,sy(hi[i]),color)
      dot(sx[i],sy(val[i]),color,.8)
      txt(sx[i],top+162,ages[i],11,p$mut,align=.5)
    }
    txt(sx[10]-12,sy(val[10])-8,formatC(val[10],format="f",digits=digits,big.mark=","),14,color,TRUE,1)
  }
  panel(107,"Head-injury ED visits",a$visit_rate,a$visit_rate_lower,a$visit_rate_upper,6000,p$rust,c(0,3000,6000),0)
  panel(303,"TBI deaths",a$mortality_rate,a$mortality_lower,a$mortality_upper,180,p$sage,c(0,80,160),1)
  txt(16,499,"Whiskers show survey 95% intervals (visits) and published intervals (deaths).",12.5)
  foot(535,"NEISS / Census; Healthy People 2030 / NVSS. Independent events grouped by age.")
}

charts <- list(annual,heat,care,diagnosis,profiles)
names(charts)<-c("01_annual_burden","02_age_product_heatmap","03_burden_and_care","04_diagnosis_bars","05_age_and_mortality_context")
heights<-c(476,602,579,504,557)
for(i in seq_along(charts)) for(edition in c("light","dark","print")){
  is_dark<-edition=="dark"; p<-if(is_dark) dark else light
  h<-heights[i]; stem<-names(charts)[i]
  if(edition=="print") cairo_pdf(file.path(out,paste0(stem,".pdf")),width=8,height=h/90,bg=p$bg)
  else png(file.path(out,paste0(stem,if(is_dark)"-dark" else "",".png")),width=1440,height=h*2,res=180,type="cairo",bg=p$bg)
  par(mar=rep(0,4),xaxs="i",yaxs="i",family="sans",ps=12)
  plot.new();plot.window(xlim=c(0,720),ylim=c(h,0))
  charts[[i]](); dev.off()
}


