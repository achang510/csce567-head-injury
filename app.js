"use strict";
const selector=document.getElementById("year");
selector.addEventListener("change",()=>{let count=0;document.querySelectorAll("tbody tr").forEach(row=>{row.hidden=selector.value!=="all"&&row.dataset.year!==selector.value;if(!row.hidden)count++;});document.getElementById("table-status").textContent=`${count} age/year rows shown. Comparison charts remain fixed at 2024.`;});
