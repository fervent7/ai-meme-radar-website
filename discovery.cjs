'use strict';
const ORIGIN='https://aimemeradar.com';
const urlFor=name=>ORIGIN+(name==='index.html'?'/':'/'+name);
const titles={
 'index.html':'Independent Multichain Blockchain Intelligence',
 'research.html':'Holder Growth Calculator for Token Research',
 'developers.html':'Holder Comparison JSON Schema and Field Guide',
 'methods.html':'Wallet DNA, Holder Concentration and Liquidity Research',
 'intelligence.html':'Token Intelligence and Passport Examples',
 'liquidity.html':'Liquidity Intelligence and Pool Risk Research',
 'community.html':'Research Community and Support',
 'products.html':'Research Tools and Availability',
 'investors.html':'Platform Overview and Investor Enquiries',
 'future.html':'Planned Multichain Research Capabilities',
 'roadmap.html':'Blockchain Intelligence Development Roadmap',
 'automation.html':'Research Automation Roadmap'
};
const deny='User-agent: *\nDisallow: /\n';
function robots(preview){
 if(preview)return deny;
 // Named agents need the same exclusions as the wildcard group.
 const rules='Allow: /\nDisallow: /api/\nDisallow: /frontend-v4-review/\nDisallow: /account/\nDisallow: /private/\n';
 return ['*','OAI-SearchBot','Googlebot','bingbot'].map(bot=>'User-agent: '+bot+'\n'+rules).join('\n')+
  '\nSitemap: '+ORIGIN+'/sitemap.xml\n';
}
function settings(env){
 const preview=env.DISCOVERY_PROFILE==='preview'||(env.RENDER==='true'&&env.DISCOVERY_PROFILE!=='public');
 if(env.DISCOVERY_PROFILE&&!['preview','public'].includes(env.DISCOVERY_PROFILE))throw Error('Unknown discovery profile');
 if(preview)return {preview,verification:[]};
 const verification=[];
 for(const [key,name] of [['GOOGLE_SITE_VERIFICATION','google-site-verification'],['BING_SITE_VERIFICATION','msvalidate.01']]){
  if(!env[key])continue;
  if(!/^[A-Za-z0-9_-]{8,256}$/.test(env[key]))throw Error('Invalid '+key);
  verification.push(`<meta name="${name}" content="${env[key]}">`);
 }
 const key=env.INDEXNOW_KEY;
 if(key&&!/^[a-zA-Z0-9-]{8,128}$/.test(key))throw Error('Invalid INDEXNOW_KEY');
 if(key==='robots')throw Error('Reserved verification filename');
 return {preview,verification,key};
}
const escapeAttribute=value=>value.replaceAll('&','&amp;').replaceAll('"','&quot;')
 .replaceAll('<','&lt;').replaceAll('>','&gt;');
function metadata(name,html,description,config){
 if(!titles[name]||!description||!/<title>[^<>]+<\/title>/i.test(html))throw Error('Missing discovery metadata for '+name);
 const title=titles[name]+' | AI Meme Radar', url=urlFor(name), image=ORIGIN+'/brand-icon-512.png';
 const org={'@id':ORIGIN+'/#organization'};
 const graph=[{'@type':'Organization',...org,name:'AI Meme Radar',url:ORIGIN+'/',logo:image,
  sameAs:['https://x.com/aimemeradar','https://t.me/AIMemeRadarCommunity']},
  {'@type':'WebSite','@id':ORIGIN+'/#site',name:'AI Meme Radar',url:ORIGIN+'/',publisher:org},
  {'@type':name==='developers.html'?'TechArticle':name==='methods.html'?'Article':'WebPage',
   '@id':url+'#page',url,name:title,headline:titles[name],description,inLanguage:'en',
   isPartOf:{'@id':ORIGIN+'/#site'},publisher:org,author:org}];
 if(name==='research.html')graph.push({'@type':'SoftwareApplication','@id':url+'#worksheet',
  name:'AI Meme Radar holder comparison worksheet',url,applicationCategory:'UtilitiesApplication',
  operatingSystem:'Web browser',isAccessibleForFree:true,description,publisher:org});
 const tags=[
  '<link rel="canonical" href="'+url+'">',
  '<meta name="description" content="'+escapeAttribute(description)+'">',
  ...(config.preview?['<meta name="robots" content="noindex,nofollow">']:config.verification),
  ...Object.entries({'og:title':title,'og:description':description,'og:url':url,'og:site_name':'AI Meme Radar',
   'og:type':['methods.html','developers.html'].includes(name)?'article':'website',
   'og:image':image,'og:image:alt':'AI Meme Radar logo','og:image:width':'512','og:image:height':'512'})
   .map(([k,v])=>`<meta property="${k}" content="${escapeAttribute(v)}">`),
  ...Object.entries({card:'summary',site:'@aimemeradar',title,description,image,'image:alt':'AI Meme Radar logo'})
   .map(([k,v])=>`<meta name="twitter:${k}" content="${escapeAttribute(v)}">`),
  '<script type="application/ld+json">'+JSON.stringify({'@context':'https://schema.org','@graph':graph}).replaceAll('<','\\u003c')+'</script>'
 ];
 return html.replace(/<title>[^<>]+<\/title>/i,'<title>'+title+'</title>').replace(/<meta\s+name="description"[^>]*>\s*/ig,'')
  .replace('</head>',tags.join('\n')+'\n</head>');
}
module.exports={ORIGIN,urlFor,settings,metadata,robots,deny};
