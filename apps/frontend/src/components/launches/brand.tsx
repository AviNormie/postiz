// Fork change (FORK_CHANGES.md): the brand and the AGPL source link on the
// pages a customer sees. Read on the server at runtime, so one image serves
// any brand. Client components get the name through useVariables().brandName
export const brandName = process.env.NEXT_PUBLIC_BRAND_NAME || 'Marketer';

export const SourceLink = () => (
  <a
    href={
      process.env.NEXT_PUBLIC_SOURCE_URL ||
      'https://github.com/AviNormie/postiz'
    }
    target="_blank"
    rel="noopener noreferrer"
    className="py-[12px] text-center text-[12px] text-[#9C9C9C] hover:text-white"
  >
    Source code
  </a>
);
